import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Consommation du quota de questions (README Écoles, section 10 ; README RAG, 7.5).
 *
 * La limite et le mode vivent sur l'école (`ecoles.ecoles`) ; le RAG compte ici :
 * - `rag.usage_ecole` : questions de l'école pour le mois, avec la part par personne FIGÉE
 *   au début du mois (quota ÷ comptes actifs non administrateurs, arrondi vers le bas) ;
 * - `rag.usage_utilisateur` : questions de chaque personne pour le mois.
 * Les indicateurs `alerte_*` évitent d'envoyer deux fois la même alerte.
 */
export class RagQuota1710000000011 implements MigrationInterface {
  name = 'RagQuota1710000000011';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS rag;`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS rag.usage_ecole (
        ecole_id uuid NOT NULL,
        periode character(7) NOT NULL,
        questions integer NOT NULL DEFAULT 0 CHECK (questions >= 0),
        quota_reference integer NULL,
        nb_comptes integer NOT NULL DEFAULT 0,
        part_utilisateur integer NULL,
        alerte_seuil_envoyee boolean NOT NULL DEFAULT false,
        alerte_max_envoyee boolean NOT NULL DEFAULT false,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        PRIMARY KEY (ecole_id, periode)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS rag.usage_utilisateur (
        utilisateur_id uuid NOT NULL,
        periode character(7) NOT NULL,
        ecole_id uuid NOT NULL,
        questions integer NOT NULL DEFAULT 0 CHECK (questions >= 0),
        alerte_seuil_envoyee boolean NOT NULL DEFAULT false,
        alerte_max_envoyee boolean NOT NULL DEFAULT false,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        PRIMARY KEY (utilisateur_id, periode)
      );
      CREATE INDEX IF NOT EXISTS "IDX_usage_utilisateur_ecole" ON rag.usage_utilisateur (ecole_id, periode);
    `);

    // Comme les autres tables du RAG : accès uniquement par le serveur
    await queryRunner.query(`ALTER TABLE rag.usage_ecole ENABLE ROW LEVEL SECURITY;`);
    await queryRunner.query(`ALTER TABLE rag.usage_utilisateur ENABLE ROW LEVEL SECURITY;`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS rag.usage_utilisateur;`);
    await queryRunner.query(`DROP TABLE IF EXISTS rag.usage_ecole;`);
  }
}
