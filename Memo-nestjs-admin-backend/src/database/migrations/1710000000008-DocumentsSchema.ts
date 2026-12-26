import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Module « Documents » (schéma `documents`).
 *
 * - `documents` : un document appartient à UN espace (copie de son école pour l'isolation).
 *   Deux statuts distincts (question 2 du README RAG) :
 *     • publication : brouillon, publie, archive ;
 *     • traitement : porté par chaque version (ci-dessous).
 *   Suppression logique (`supprime_a`) : la ligne et le fichier restent pour l'historique.
 * - `versions` : chaque fichier déposé, avec son empreinte SHA-256 et son chemin dans Storage.
 *   C'est aussi la FILE DE TRAITEMENT lue par le Worker du RAG :
 *     statut_traitement : en_attente, en_cours, disponible, erreur, erreur_definitive, annulee ;
 *     etape             : ocr, segmentation, indexation (les 6 états visibles du cadrage) ;
 *     reserve_a         : pour remettre en file une version restée bloquée (« watchdog ») ;
 *     disponible_a      : date du prochain essai après une erreur.
 *   `documents.version_active_id` désigne la version dont les passages sont interrogeables :
 *   l'ancienne reste active tant que la nouvelle n'est pas disponible.
 */
export class DocumentsSchema1710000000008 implements MigrationInterface {
  name = 'DocumentsSchema1710000000008';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS documents;`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS documents.documents (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        espace_id uuid NOT NULL,
        ecole_id uuid NOT NULL,
        titre character varying(255) NOT NULL,
        description text NULL,
        auteur character varying(255) NULL,
        date_document date NULL,
        tags text[] NOT NULL DEFAULT '{}',
        statut_publication character varying(20) NOT NULL DEFAULT 'publie'
          CHECK (statut_publication IN ('brouillon', 'publie', 'archive')),
        version_courante_id uuid NULL,
        version_active_id uuid NULL,
        cree_par uuid NULL,
        modifie_par uuid NULL,
        supprime_a TIMESTAMP WITH TIME ZONE NULL,
        supprime_par uuid NULL,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_documents_espace" ON documents.documents(espace_id) WHERE supprime_a IS NULL;
      CREATE INDEX IF NOT EXISTS "IDX_documents_ecole" ON documents.documents(ecole_id) WHERE supprime_a IS NULL;
      CREATE INDEX IF NOT EXISTS "IDX_documents_titre" ON documents.documents(LOWER(titre));
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS documents.versions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        document_id uuid NOT NULL REFERENCES documents.documents(id) ON DELETE CASCADE,
        numero integer NOT NULL,
        nom_fichier character varying(255) NOT NULL,
        type_mime character varying(100) NOT NULL,
        taille_octets bigint NOT NULL,
        empreinte_sha256 character(64) NOT NULL,
        chemin_stockage character varying(500) NOT NULL,
        commentaire text NULL,
        statut_traitement character varying(20) NOT NULL DEFAULT 'en_attente'
          CHECK (statut_traitement IN ('en_attente', 'en_cours', 'disponible', 'erreur', 'erreur_definitive', 'annulee')),
        etape character varying(20) NULL CHECK (etape IS NULL OR etape IN ('ocr', 'segmentation', 'indexation')),
        tentatives integer NOT NULL DEFAULT 0,
        reserve_a TIMESTAMP WITH TIME ZONE NULL,
        disponible_a TIMESTAMP WITH TIME ZONE NULL,
        derniere_erreur text NULL,
        traite_a TIMESTAMP WITH TIME ZONE NULL,
        depose_par uuid NULL,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_versions_document_numero" UNIQUE (document_id, numero)
      );
      CREATE INDEX IF NOT EXISTS "IDX_versions_document" ON documents.versions(document_id);
      CREATE INDEX IF NOT EXISTS "IDX_versions_file"
        ON documents.versions(statut_traitement, disponible_a, cree_a)
        WHERE statut_traitement IN ('en_attente', 'erreur', 'en_cours');
    `);

    // Les tables ne sont jamais lues par l'API publique de Supabase : RLS activée, sans policy
    await queryRunner.query(`
      ALTER TABLE documents.documents ENABLE ROW LEVEL SECURITY;
      ALTER TABLE documents.versions ENABLE ROW LEVEL SECURITY;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS documents.versions;
      DROP TABLE IF EXISTS documents.documents;
    `);
  }
}
