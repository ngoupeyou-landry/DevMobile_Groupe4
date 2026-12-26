import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Journal d'audit (cahier EF-AP-04 : trace non répudiable des actions d'administration).
 *
 * Trois protections :
 * 1. AJOUT SEUL : un déclencheur refuse toute modification ou suppression, même au serveur ;
 * 2. CHAÎNAGE : chaque entrée porte l'empreinte SHA-256 de son contenu ET de l'entrée
 *    précédente. Modifier une ligne en contournant le déclencheur casse la chaîne, ce que la
 *    vérification (`GET /audit/verification`) détecte ;
 * 3. `ecole_id` sur chaque entrée : un Administrateur école ne lit que l'audit de son école.
 */
export class AuditJournal1710000000013 implements MigrationInterface {
  name = 'AuditJournal1710000000013';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS audit;`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS audit.journal (
        id bigserial PRIMARY KEY,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL,
        action character varying(80) NOT NULL,
        categorie character varying(30) NOT NULL,
        resultat character varying(10) NOT NULL DEFAULT 'succes',
        auteur_id uuid NULL,
        ecole_id uuid NULL,
        cible_type character varying(40) NULL,
        cible_id character varying(100) NULL,
        details jsonb NOT NULL DEFAULT '{}',
        empreinte_precedente character(64) NULL,
        empreinte character(64) NOT NULL
      );
      CREATE INDEX IF NOT EXISTS "IDX_journal_ecole_date" ON audit.journal (ecole_id, cree_a DESC);
      CREATE INDEX IF NOT EXISTS "IDX_journal_date" ON audit.journal (cree_a DESC);
      CREATE INDEX IF NOT EXISTS "IDX_journal_auteur" ON audit.journal (auteur_id);
      CREATE INDEX IF NOT EXISTS "IDX_journal_cible" ON audit.journal (cible_id);
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION audit.refuser_modification() RETURNS trigger AS $$
      BEGIN
        RAISE EXCEPTION 'Le journal d''audit est en ajout seul : modification et suppression interdites.';
      END;
      $$ LANGUAGE plpgsql;
    `);
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS journal_ajout_seul ON audit.journal;
      CREATE TRIGGER journal_ajout_seul BEFORE UPDATE OR DELETE ON audit.journal
        FOR EACH ROW EXECUTE FUNCTION audit.refuser_modification();
      DROP TRIGGER IF EXISTS journal_sans_vidage ON audit.journal;
      CREATE TRIGGER journal_sans_vidage BEFORE TRUNCATE ON audit.journal
        FOR EACH STATEMENT EXECUTE FUNCTION audit.refuser_modification();
    `);
    await queryRunner.query(`ALTER TABLE audit.journal ENABLE ROW LEVEL SECURITY;`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Retour arrière volontairement explicite : il détruit la trace d'audit
    await queryRunner.query(`DROP TABLE IF EXISTS audit.journal;`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS audit.refuser_modification();`);
    await queryRunner.query(`DROP SCHEMA IF EXISTS audit;`);
  }
}
