import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Module « RAG » (schéma `rag`) : les passages indexés (README Module RAG, 5.4).
 *
 * Écarts volontaires avec le schéma du README, pour qu'il fonctionne réellement :
 * - `embedding vector(768)` et non 1024 : dimension réduite de `gemini-embedding-001`
 *   (taille recommandée ; l'index HNSW de pgvector est limité à 2 000 dimensions) ;
 * - `tsv` n'est PAS une colonne générée : `unaccent()` n'est pas IMMUTABLE et PostgreSQL refuse
 *   donc `GENERATED ALWAYS AS (to_tsvector('french', unaccent(contenu)))`. La valeur est calculée
 *   à l'insertion avec la même expression, qui sera reprise telle quelle par la recherche.
 *
 * Règles conservées :
 * - `espace_id` et `ecole_id` sont COPIÉS sur chaque passage : le filtre des droits s'écrit dans la
 *   requête de recherche elle-même, sans jointure ;
 * - `actif` est faux à l'écriture et ne passe à vrai qu'à l'activation atomique ; les index sont
 *   partiels (`WHERE actif`) : les passages d'une version remplacée ne coûtent plus rien.
 */
// Valeur figée dans la migration (une migration ne doit pas dépendre du code applicatif).
// Elle DOIT rester égale à DIMENSION_EMBEDDING dans src/modules/rag/rag.constants.ts.
const DIMENSION_EMBEDDING = 768;

export class RagPassagesSchema1710000000009 implements MigrationInterface {
  name = 'RagPassagesSchema1710000000009';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Sur Supabase, les extensions sont souvent déjà installées dans le schéma « extensions »
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS vector;`);
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS unaccent;`);
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS rag;`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS rag.passages (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        document_id uuid NOT NULL,
        version_id uuid NOT NULL,
        espace_id uuid NOT NULL,
        ecole_id uuid NOT NULL,
        contenu text NOT NULL,
        tsv tsvector NOT NULL,
        embedding vector(${DIMENSION_EMBEDDING}) NOT NULL,
        page integer NULL,
        zone jsonb NULL,
        position integer NOT NULL,
        langue character varying(10) NULL,
        actif boolean NOT NULL DEFAULT false,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_passages_hnsw"
        ON rag.passages USING hnsw (embedding vector_cosine_ops) WHERE actif;
      CREATE INDEX IF NOT EXISTS "IDX_passages_tsv" ON rag.passages USING gin (tsv) WHERE actif;
      CREATE INDEX IF NOT EXISTS "IDX_passages_espace" ON rag.passages (espace_id) WHERE actif;
      CREATE INDEX IF NOT EXISTS "IDX_passages_document" ON rag.passages (document_id, version_id);
    `);

    // Jamais lisible par l'API publique de Supabase : RLS activée, sans aucune policy
    await queryRunner.query(`ALTER TABLE rag.passages ENABLE ROW LEVEL SECURITY;`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS rag.passages;`);
  }
}
