import { Inject, Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { FileTraitementService } from '../../documents';
import { EMBEDDING_PROVIDER, EmbeddingProvider, ErreurEmbeddings } from '../embeddings/embedding.provider';
import { CandidatPassage, RechercheRepository } from './recherche.repository';
import { ModeReranker, RERANKER, Reranker, RerankerProtege } from './reranker';
import { AccesCacheService } from '../cache/acces-cache.service';
import { RagCacheService } from '../cache/rag-cache.service';

/** Durée de vie du vecteur d'une question en cache (une question identique revient souvent). */
const TTL_VECTEUR_SECONDES = 24 * 3600;

/** Nombre de candidats de chaque branche, puis après fusion (README RAG, 5.3 et 5.5). */
const K_VECTEUR = 40;
const K_MOTS = 40;
const K_FUSION = 20;

export type StatutRecherche =
  /** Des passages pertinents ont été trouvés. */
  | 'ok'
  /** La personne n'a accès à aucun espace : aucune recherche n'est faite. */
  | 'aucun_espace'
  /** Rien d'assez pertinent dans ses espaces : il faudra le dire, sans appeler le modèle. */
  | 'preuve_insuffisante';

export interface PassageTrouve {
  id: string;
  documentId: string;
  versionId: string;
  espaceId: string;
  titreDocument: string;
  numeroVersion: number | null;
  page: number | null;
  zone: CandidatPassage['zone'];
  contenu: string;
  similarite: number | null;
  trouvePar: 'sens' | 'mots' | 'sens_et_mots';
}

/** Filtres de la recherche directe (hors chat). Tous facultatifs ; ils ne font que réduire. */
export interface FiltresRecherche {
  espaceIds?: string[];
  tags?: string[];
  auteur?: string;
  dateMin?: string;
  dateMax?: string;
}

export interface ResultatRecherche {
  statut: StatutRecherche;
  passages: PassageTrouve[];
  /** Reranker réellement utilisé : aucun, gemini, echec (ordre RRF gardé) ou coupe. */
  reranker: ModeReranker;
  nbCandidats: number;
  nbEspacesInterroges: number;
  /** Contexte d'autorisation : la liste exacte utilisée par la recherche. */
  espacesAccessibles: string[];
  dureeMs: number;
}

/**
 * Phase 2 du RAG, partie « retrouver » (README RAG, 6.2 étapes 2, 3, 7, 8 et 9).
 *
 * Ordre IMPOSÉ par le cadrage : la liste des espaces accessibles est calculée AVANT toute
 * recherche, et appliquée DANS la requête. Rien n'est filtré après coup.
 */
@Injectable()
export class RechercheService {
  private readonly logger = new Logger(RechercheService.name);
  private readonly reranker: RerankerProtege;
  private readonly seuilSimilarite: number;
  private readonly passagesPrompt: number;

  constructor(
    private readonly acces: AccesCacheService,
    private readonly repository: RechercheRepository,
    private readonly fileTraitement: FileTraitementService,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
    @Inject(RERANKER) reranker: Reranker,
    config: ConfigService,
    private readonly cache: RagCacheService,
  ) {
    this.reranker = new RerankerProtege(reranker, Number(config.get('RERANKER_TIMEOUT_MS')) || 2500);
    this.seuilSimilarite = Number(config.get('RAG_SEUIL_SIMILARITE') ?? 0.55);
    this.passagesPrompt = Number(config.get('RAG_PASSAGES_PROMPT')) || 8;
  }

  /**
   * Retrouve les passages les plus utiles pour une question, UNIQUEMENT dans les espaces que
   * la personne peut interroger. Les filtres de la recherche directe ne font que RÉDUIRE cette
   * liste : ils ne l'élargissent jamais (README RAG, 6.4).
   */
  async rechercher(
    utilisateurId: string,
    question: string,
    limite = this.passagesPrompt,
    filtres: FiltresRecherche = {},
  ): Promise<ResultatRecherche> {
    const debut = Date.now();

    // 2. Les droits d'abord : espaces affectés avec « interroger » + leurs ancêtres,
    //    limités aux espaces actifs d'écoles actives (module Affectations)
    const espaces = await this.acces.findAccessibleEspaceIds(utilisateurId);

    // 3. Court-circuit : sans espace, ni vecteur, ni requête, ni modèle
    if (espaces.length === 0) {
      return this.resultat('aucun_espace', [], 'aucun', 0, espaces, debut);
    }

    // Filtres facultatifs : INTERSECTION avec les droits, puis métadonnées des documents
    const espacesCibles = filtres.espaceIds?.length
      ? espaces.filter((id) => filtres.espaceIds!.includes(id))
      : espaces;
    let documentIds: string[] | null = null;
    if (filtres.tags?.length || filtres.auteur?.trim() || filtres.dateMin || filtres.dateMax) {
      documentIds = await this.fileTraitement.documentsCorrespondants({
        espaceIds: espacesCibles,
        tags: filtres.tags,
        auteur: filtres.auteur,
        dateMin: filtres.dateMin,
        dateMax: filtres.dateMax,
      });
    }
    if (espacesCibles.length === 0 || (documentIds !== null && documentIds.length === 0)) {
      return this.resultat('preuve_insuffisante', [], 'aucun', 0, espaces, debut);
    }

    // 7. Vecteur de la question
    const vecteur = await this.vectoriser(question);

    // 8. Recherche hybride filtrée par les droits
    const candidats = await this.repository.rechercher({
      vecteurQuestion: vecteur,
      texteQuestion: question,
      espacesAccessibles: espacesCibles,
      documentIds,
      kVecteur: K_VECTEUR,
      kMots: K_MOTS,
      kFinal: K_FUSION,
    });

    // 9. Pertinence : un passage compte s'il contient des mots de la question, ou s'il est
    //    assez proche par le sens. Sinon : « preuve insuffisante », sans appeler le modèle.
    const pertinents = candidats.filter(
      (c) => c.rangMots !== null || (c.similarite ?? 0) >= this.seuilSimilarite,
    );
    if (pertinents.length === 0) {
      return this.resultat('preuve_insuffisante', [], 'aucun', candidats.length, espaces, debut);
    }

    // Reclassement (protégé : en cas d'échec, l'ordre RRF est gardé), puis les N meilleurs
    const { ordre, mode } = await this.reranker.reclasser(
      question,
      pertinents.map((c) => ({ id: c.id, texte: c.contenu })),
    );
    const parId = new Map(pertinents.map((c) => [c.id, c]));
    const retenus = ordre.slice(0, limite).map((id) => parId.get(id)!);

    // Titre et version des documents, demandés au module Documents
    const versions = await this.fileTraitement.resumesVersions(retenus.map((c) => c.versionId));
    const passages: PassageTrouve[] = retenus.map((c) => ({
      id: c.id,
      documentId: c.documentId,
      versionId: c.versionId,
      espaceId: c.espaceId,
      titreDocument: versions.get(c.versionId)?.titre ?? 'Document',
      numeroVersion: versions.get(c.versionId)?.numero ?? null,
      page: c.page,
      zone: c.zone,
      contenu: c.contenu,
      similarite: c.similarite === null ? null : Math.round(c.similarite * 1000) / 1000,
      trouvePar: c.rangVecteur !== null && c.rangMots !== null ? 'sens_et_mots' : c.rangMots !== null ? 'mots' : 'sens',
    }));

    return this.resultat('ok', passages, mode, candidats.length, espaces, debut);
  }

  /**
   * Vecteur de la question, gardé en cache 24 h : même modèle + même question (normalisée)
   * = même vecteur. La clé est une empreinte : le texte de la question n'est pas stocké.
   */
  private async vectoriser(question: string): Promise<number[]> {
    const normalisee = question.trim().replace(/s+/g, ' ').toLowerCase();
    const cle = `emb:${this.embeddings.modele}:${createHash('sha256').update(normalisee).digest('hex')}`;
    const enCache = await this.cache.lireJson<number[]>(cle);
    if (Array.isArray(enCache) && enCache.length > 0) return enCache;
    try {
      const vecteur = await this.embeddings.vectoriserQuestion(question);
      await this.cache.ecrireJson(cle, vecteur, TTL_VECTEUR_SECONDES);
      return vecteur;
    } catch (err: any) {
      // Pas de repli silencieux vers un autre mode de recherche (README RAG, 11)
      const nonConfigure = err instanceof ErreurEmbeddings && !err.temporaire;
      this.logger.error(`Vectorisation de la question impossible : ${err?.message}`);
      throw new ServiceUnavailableException(
        nonConfigure
          ? 'La recherche n’est pas encore configurée sur ce serveur.'
          : 'La recherche est momentanément indisponible. Réessayez dans quelques instants.',
      );
    }
  }

  private resultat(
    statut: StatutRecherche,
    passages: PassageTrouve[],
    reranker: ModeReranker,
    nbCandidats: number,
    espaces: string[],
    debut: number,
  ): ResultatRecherche {
    return {
      statut,
      passages,
      reranker,
      nbCandidats,
      nbEspacesInterroges: espaces.length,
      espacesAccessibles: espaces,
      dureeMs: Date.now() - debut,
    };
  }
}
