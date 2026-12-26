import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';

/** Passage prêt à être écrit. */
export interface NouveauPassage {
  documentId: string;
  versionId: string;
  espaceId: string;
  ecoleId: string;
  contenu: string;
  embedding: number[];
  page: number | null;
  zone: { x: number; y: number; largeur: number; hauteur: number } | null;
  position: number;
  langue: string | null;
}

/** Nombre de passages écrits par instruction INSERT. */
const LOT_INSERTION = 50;

/**
 * Accès à `rag.passages`. Tout le SQL de pgvector est isolé ici : les services ne le voient pas
 * (README RAG, 2.3). La table appartient au module RAG ; aucun autre module ne la lit.
 */
@Injectable()
export class PassageRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async transaction<T>(travail: (manager: EntityManager) => Promise<T>): Promise<T> {
    return this.dataSource.transaction(travail);
  }

  /** Supprime les passages d'une version (reprise après un échec : jamais de doublons). */
  async supprimerVersion(versionId: string, manager?: EntityManager): Promise<void> {
    await (manager ?? this.dataSource).query(`DELETE FROM rag.passages WHERE version_id = $1`, [versionId]);
  }

  /**
   * Écrit les passages INACTIFS : rien n'est récupérable tant que l'activation atomique n'a pas
   * eu lieu. L'index lexical est calculé avec l'expression que la recherche réutilisera.
   */
  async inserer(passages: NouveauPassage[], manager?: EntityManager): Promise<void> {
    const executeur = manager ?? this.dataSource;
    for (let i = 0; i < passages.length; i += LOT_INSERTION) {
      const lot = passages.slice(i, i + LOT_INSERTION);
      const valeurs: unknown[] = [];
      const lignes = lot.map((p, n) => {
        const b = n * 10;
        valeurs.push(
          p.documentId,
          p.versionId,
          p.espaceId,
          p.ecoleId,
          p.contenu,
          `[${p.embedding.join(',')}]`,
          p.page,
          p.zone ? JSON.stringify(p.zone) : null,
          p.position,
          p.langue,
        );
        return (
          `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, ` +
          `to_tsvector('french', unaccent($${b + 5})), $${b + 6}::vector, $${b + 7}, $${b + 8}::jsonb, $${b + 9}, $${b + 10}, false)`
        );
      });
      await executeur.query(
        `INSERT INTO rag.passages
           (document_id, version_id, espace_id, ecole_id, contenu, tsv, embedding, page, zone, position, langue, actif)
         VALUES ${lignes.join(', ')}`,
        valeurs,
      );
    }
  }

  /**
   * ACTIVATION ATOMIQUE (README RAG, 6.1 étape 8), à exécuter dans la transaction fournie :
   * les passages de la nouvelle version deviennent récupérables (si le document est publié et non
   * supprimé), ceux des autres versions du document cessent de l'être. À aucun moment il n'y a
   * ni trou, ni double version.
   */
  async activerVersion(documentId: string, versionId: string, recuperable: boolean, manager: EntityManager): Promise<number> {
    await manager.query(
      `UPDATE rag.passages SET actif = false WHERE document_id = $1 AND version_id <> $2 AND actif`,
      [documentId, versionId],
    );
    const resultat = await manager.query(
      `UPDATE rag.passages SET actif = $2 WHERE version_id = $1`,
      [versionId, recuperable],
    );
    return Array.isArray(resultat) ? Number(resultat[1] ?? 0) : 0;
  }

  /** Rend récupérables (ou non) les passages de la version active d'un document. */
  async changerRecuperabilite(documentId: string, versionActiveId: string | null, recuperable: boolean): Promise<void> {
    if (!recuperable || !versionActiveId) {
      await this.dataSource.query(`UPDATE rag.passages SET actif = false WHERE document_id = $1 AND actif`, [documentId]);
      return;
    }
    await this.transaction(async (manager) => {
      await this.activerVersion(documentId, versionActiveId, true, manager);
    });
  }

  /** Déplacement du document : la copie de l'espace suit (le filtre des droits en dépend). */
  async changerEspace(documentId: string, espaceId: string): Promise<void> {
    await this.dataSource.query(`UPDATE rag.passages SET espace_id = $2 WHERE document_id = $1`, [
      documentId,
      espaceId,
    ]);
  }

  async compterActifs(documentId: string): Promise<number> {
    const [ligne] = await this.dataSource.query(
      `SELECT COUNT(*)::int AS n FROM rag.passages WHERE document_id = $1 AND actif`,
      [documentId],
    );
    return ligne?.n ?? 0;
  }

  /**
   * Un passage, même inactif : une citation renvoie à la version utilisée AU MOMENT de la réponse,
   * même si une version plus récente l'a remplacée depuis (cahier, EF-AE-05).
   */
  async trouver(id: string): Promise<{
    id: string;
    documentId: string;
    versionId: string;
    espaceId: string;
    page: number | null;
    zone: NouveauPassage['zone'];
    contenu: string;
    actif: boolean;
  } | null> {
    const [ligne] = await this.dataSource.query(
      `SELECT id, document_id, version_id, espace_id, page, zone, contenu, actif FROM rag.passages WHERE id = $1`,
      [id],
    );
    if (!ligne) return null;
    return {
      id: ligne.id,
      documentId: ligne.document_id,
      versionId: ligne.version_id,
      espaceId: ligne.espace_id,
      page: ligne.page,
      zone: ligne.zone,
      contenu: ligne.contenu,
      actif: ligne.actif,
    };
  }

  /** Passages d'une version, dans l'ordre du document (recherche hors ligne sur l'appareil). */
  async passagesDeVersion(versionId: string): Promise<
    { id: string; page: number | null; position: number; zone: NouveauPassage['zone']; contenu: string; langue: string | null }[]
  > {
    return this.dataSource.query(
      `SELECT id, page, position, zone, contenu, langue FROM rag.passages
        WHERE version_id = $1 ORDER BY page NULLS FIRST, position`,
      [versionId],
    );
  }
}
