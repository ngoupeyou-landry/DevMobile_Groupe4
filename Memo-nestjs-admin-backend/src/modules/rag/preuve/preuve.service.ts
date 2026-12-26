import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AccesService } from '../../affectations';
import { FileTraitementService } from '../../documents';
import { PassageRepository } from '../indexation/passage.repository';
import { EVENEMENTS, EvenementCitationRefusee } from '../../../shared/events/noms-evenements';

/** Durée de vie de l'URL signée : courte, car une URL émise reste valable même si le droit est retiré. */
export const DUREE_URL_PREUVE_SECONDES = 300;

/** Pourquoi une source n'est plus consultable. */
export type RaisonIndisponibilite = 'acces_retire' | 'document_supprime' | 'document_non_publie';

export interface Preuve {
  passage_id: string;
  disponible: boolean;
  raison: RaisonIndisponibilite | null;
  document_id: string;
  version_id: string;
  /** Les champs suivants sont absents (null) quand la source n'est pas disponible. */
  titre_document: string | null;
  numero_version: number | null;
  /** Faux si une version plus récente existe : la preuve montre celle qui a servi à la réponse. */
  version_courante: boolean | null;
  nom_fichier: string | null;
  type_mime: string | null;
  page: number | null;
  zone: { x: number; y: number; largeur: number; hauteur: number } | null;
  extrait: string | null;
  url: string | null;
  expire_dans: number | null;
}

/**
 * Ouvrir la preuve d'une citation (README RAG, 6.3) :
 *   1. charger le passage ;
 *   2. revérifier que son espace fait partie des espaces accessibles de la personne À CET INSTANT,
 *      et que le document est toujours publié et non supprimé ;
 *   3. demander à Documents une URL signée de courte durée pour le fichier de CETTE version ;
 *   4. renvoyer le titre, la version, la page, la zone et l'extrait.
 *
 * Aucune URL n'est signée sans cette vérification. Si la source n'est plus consultable, la réponse
 * est « source non disponible », sans extrait ni lien ; la réponse reste dans l'historique.
 */
@Injectable()
export class PreuveService {
  private readonly logger = new Logger(PreuveService.name);

  constructor(
    private readonly passages: PassageRepository,
    private readonly acces: AccesService,
    private readonly fileTraitement: FileTraitementService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async ouvrir(passageId: string, utilisateurId: string): Promise<Preuve> {
    // 1. Le passage, même d'une version remplacée depuis
    const passage = await this.passages.trouver(passageId);
    if (!passage) throw new NotFoundException('Citation introuvable');

    // 2. Les droits ACTUELS, puis l'état ACTUEL du document
    const [espaces, version] = await Promise.all([
      this.acces.findAccessibleEspaceIds(utilisateurId),
      this.fileTraitement.trouverVersion(passage.versionId),
    ]);
    const base = { passage_id: passage.id, document_id: passage.documentId, version_id: passage.versionId };

    let raison: RaisonIndisponibilite | null = null;
    if (!espaces.includes(passage.espaceId)) raison = 'acces_retire';
    else if (!version || version.supprime) raison = 'document_supprime';
    else if (!version.publie) raison = 'document_non_publie';

    if (raison || !version) {
      // Tracé pour l'audit, sans aucun texte de document
      const evenement: EvenementCitationRefusee = {
        utilisateurId,
        passageId: passage.id,
        raison: raison ?? 'document_supprime',
        ecoleId: version?.ecoleId ?? null,
      };
      this.eventEmitter.emit(EVENEMENTS.CITATION_REFUSEE, evenement);
      return this.indisponible(base, raison ?? 'document_supprime');
    }

    // 3. URL signée de la version qui a servi à la réponse
    const url = await this.fileTraitement.signerUrl(passage.versionId, DUREE_URL_PREUVE_SECONDES);

    // 4. La fiche de référence (cahier 4.3) : document, version, page ou zone, extrait
    return {
      ...base,
      disponible: true,
      raison: null,
      titre_document: version.titre,
      numero_version: version.numero,
      version_courante: version.estVersionCourante,
      nom_fichier: version.nomFichier,
      type_mime: version.typeMime,
      page: passage.page,
      zone: passage.zone,
      extrait: passage.contenu,
      url,
      expire_dans: DUREE_URL_PREUVE_SECONDES,
    };
  }

  private indisponible(
    base: Pick<Preuve, 'passage_id' | 'document_id' | 'version_id'>,
    raison: RaisonIndisponibilite,
  ): Preuve {
    return {
      ...base,
      disponible: false,
      raison,
      titre_document: null,
      numero_version: null,
      version_courante: null,
      nom_fichier: null,
      type_mime: null,
      page: null,
      zone: null,
      extrait: null,
      url: null,
      expire_dans: null,
    };
  }
}
