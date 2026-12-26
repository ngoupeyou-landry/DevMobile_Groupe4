import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

/** Candidat renvoyé par la recherche hybride. */
export interface CandidatPassage {
  id: string;
  documentId: string;
  versionId: string;
  espaceId: string;
  page: number | null;
  zone: { x: number; y: number; largeur: number; hauteur: number } | null;
  contenu: string;
  /** Similarité cosinus avec la question (0 à 1), si le passage a été trouvé par le sens. */
  similarite: number | null;
  rangVecteur: number | null;
  rangMots: number | null;
  scoreRrf: number;
}

export interface ParametresRecherche {
  vecteurQuestion: number[];
  texteQuestion: string;
  /** Liste calculée AVANT la recherche ; elle est appliquée dans les deux branches de la requête. */
  espacesAccessibles: string[];
  /** Restriction facultative à certains documents (filtres de la recherche directe) ; null = aucune. */
  documentIds?: string[] | null;
  kVecteur: number;
  kMots: number;
  kFinal: number;
}

/** Constante de la fusion RRF (README RAG, 5.5). */
const CONSTANTE_RRF = 60;

/**
 * Recherche hybride dans `rag.passages` (README RAG, 5.5) : par le sens (pgvector) ET par les mots
 * (plein texte PostgreSQL), fusionnées par RRF.
 *
 * Le filtre des droits `espace_id = ANY($espaces)` est dans le WHERE de CHAQUE branche : un passage
 * interdit n'est jamais lu, ni classé, ni renvoyé (cadrage 4.7, EF-ET-10). La liste est toujours
 * un PARAMÈTRE, jamais du texte concaténé dans la requête.
 */
@Injectable()
export class RechercheRepository {
  private readonly logger = new Logger(RechercheRepository.name);
  /** pgvector ≥ 0.8.0 : balayage itératif de l'index HNSW, utile quand le filtre est sélectif. */
  private balayageIteratif: Promise<boolean> | null = null;

  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async rechercher(p: ParametresRecherche): Promise<CandidatPassage[]> {
    if (p.espacesAccessibles.length === 0) return [];
    const iteratif = await this.balayageIteratifDisponible();

    return this.dataSource.transaction(async (manager) => {
      // Réglages valables pour CETTE transaction uniquement
      await manager.query(`SET LOCAL hnsw.ef_search = 100`);
      if (iteratif) {
        await manager.query(`SET LOCAL hnsw.iterative_scan = 'relaxed_order'`);
      }

      // Chaque branche trie et limite DANS une sous-requête, pour que l'index HNSW soit utilisé ;
      // le rang est calculé ensuite, sur les seuls candidats retenus.
      const lignes: Record<string, unknown>[] = await manager.query(
        `WITH vec AS (
           SELECT s.id, s.similarite, ROW_NUMBER() OVER (ORDER BY s.distance) AS rang
           FROM (
             SELECT p.id,
                    p.embedding <=> $1::vector AS distance,
                    1 - (p.embedding <=> $1::vector) AS similarite
             FROM rag.passages p
             WHERE p.actif AND p.espace_id = ANY($2::uuid[])
               AND ($7::uuid[] IS NULL OR p.document_id = ANY($7::uuid[]))
             ORDER BY p.embedding <=> $1::vector
             LIMIT $3
           ) s
         ),
         lex AS (
           SELECT s.id, ROW_NUMBER() OVER (ORDER BY s.score DESC) AS rang
           FROM (
             SELECT p.id, ts_rank_cd(p.tsv, q) AS score
             FROM rag.passages p, websearch_to_tsquery('french', unaccent($4)) q
             WHERE p.actif AND p.espace_id = ANY($2::uuid[]) AND p.tsv @@ q
               AND ($7::uuid[] IS NULL OR p.document_id = ANY($7::uuid[]))
             ORDER BY ts_rank_cd(p.tsv, q) DESC
             LIMIT $5
           ) s
         ),
         fusion AS (
           SELECT COALESCE(v.id, l.id) AS id,
                  v.similarite,
                  v.rang AS rang_vecteur,
                  l.rang AS rang_mots,
                  COALESCE(1.0 / (${CONSTANTE_RRF} + v.rang), 0) + COALESCE(1.0 / (${CONSTANTE_RRF} + l.rang), 0) AS score_rrf
           FROM vec v FULL OUTER JOIN lex l ON v.id = l.id
         )
         SELECT p.id, p.document_id, p.version_id, p.espace_id, p.page, p.zone, p.contenu,
                f.similarite, f.rang_vecteur, f.rang_mots, f.score_rrf
         FROM fusion f
         JOIN rag.passages p ON p.id = f.id AND p.actif AND p.espace_id = ANY($2::uuid[])
         ORDER BY f.score_rrf DESC, p.id
         LIMIT $6`,
        [
          `[${p.vecteurQuestion.join(',')}]`,
          p.espacesAccessibles,
          p.kVecteur,
          p.texteQuestion,
          p.kMots,
          p.kFinal,
          p.documentIds && p.documentIds.length > 0 ? p.documentIds : null,
        ],
      );

      return lignes.map((l) => ({
        id: String(l.id),
        documentId: String(l.document_id),
        versionId: String(l.version_id),
        espaceId: String(l.espace_id),
        page: l.page === null ? null : Number(l.page),
        zone: (l.zone as CandidatPassage['zone']) ?? null,
        contenu: String(l.contenu),
        similarite: l.similarite === null ? null : Number(l.similarite),
        rangVecteur: l.rang_vecteur === null ? null : Number(l.rang_vecteur),
        rangMots: l.rang_mots === null ? null : Number(l.rang_mots),
        scoreRrf: Number(l.score_rrf),
      }));
    });
  }

  /** Lit une seule fois la version de pgvector installée. */
  private balayageIteratifDisponible(): Promise<boolean> {
    if (!this.balayageIteratif) {
      this.balayageIteratif = this.dataSource
        .query(`SELECT extversion FROM pg_extension WHERE extname = 'vector'`)
        .then((lignes: { extversion: string }[]) => {
          const version = lignes[0]?.extversion ?? '0';
          const [majeur, mineur] = version.split('.').map(Number);
          const disponible = majeur > 0 || mineur >= 8;
          this.logger.log(`pgvector ${version} : balayage itératif ${disponible ? 'activé' : 'indisponible'}`);
          return disponible;
        })
        .catch(() => {
          this.balayageIteratif = null;
          return false;
        });
    }
    return this.balayageIteratif;
  }
}
