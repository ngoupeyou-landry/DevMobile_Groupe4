import { MigrationInterface, QueryRunner } from 'typeorm';

export class SchemaParModuleEtRepresentantsLocaux1710000000002 implements MigrationInterface {
  name = 'SchemaParModuleEtRepresentantsLocaux1710000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Création des schémas PostgreSQL pour chaque module du système.
    // Note: Le schéma 'auth' est réservé par Supabase, nous utilisons 'authentification'
    await queryRunner.query(`
      CREATE SCHEMA IF NOT EXISTS ecoles;
      CREATE SCHEMA IF NOT EXISTS utilisateurs;
      CREATE SCHEMA IF NOT EXISTS authentification;
      CREATE SCHEMA IF NOT EXISTS roles;
      CREATE SCHEMA IF NOT EXISTS affectations;
      CREATE SCHEMA IF NOT EXISTS documents;
      CREATE SCHEMA IF NOT EXISTS espaces_documentaires;
      CREATE SCHEMA IF NOT EXISTS signalements;
      CREATE SCHEMA IF NOT EXISTS audit;
    `);

    // 2. Suppression des contraintes de clés étrangères cross-schémas existantes
    await queryRunner.query(`
      ALTER TABLE IF EXISTS public.refresh_token DROP CONSTRAINT IF EXISTS "FK_refresh_token_utilisateur_id";
      ALTER TABLE IF EXISTS public.utilisateurs DROP CONSTRAINT IF EXISTS "FK_utilisateurs_ecole_id";
    `);

    // 3. Migration des tables existantes de "public" vers leurs schémas de module respectifs
    await queryRunner.query(`
      ALTER TABLE IF EXISTS public.ecoles SET SCHEMA ecoles;
      ALTER TABLE IF EXISTS public.utilisateurs SET SCHEMA utilisateurs;
      ALTER TABLE IF EXISTS public.refresh_token SET SCHEMA authentification;
    `);

    // Renommage éventuel de refresh_token en refresh_tokens dans authentification si présent
    await queryRunner.query(`
      DO $$ BEGIN
        IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'authentification' AND table_name = 'refresh_token') THEN
          ALTER TABLE authentification.refresh_token RENAME TO refresh_tokens;
        END IF;
      END $$;
    `);

    // 4. Création des tables de représentants locaux (Shadow Entities / Read Models)

    // A. Dans le schéma "utilisateurs" : Représentant local de l'école (ecoles_ref)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS utilisateurs.ecoles_ref (
        id uuid PRIMARY KEY,
        nom character varying(255) NOT NULL,
        domaine_google character varying(255),
        statut character varying(50) NOT NULL DEFAULT 'active',
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
    `);

    // Synchronisation initiale des écoles vers utilisateurs.ecoles_ref
    await queryRunner.query(`
      INSERT INTO utilisateurs.ecoles_ref (id, nom, domaine_google, statut)
      SELECT id, nom, domaine_google, statut::text FROM ecoles.ecoles
      ON CONFLICT (id) DO UPDATE 
        SET nom = EXCLUDED.nom,
            domaine_google = EXCLUDED.domaine_google,
            statut = EXCLUDED.statut,
            mis_a_jour_a = now();
    `);

    // Clé étrangère locale interne au schéma "utilisateurs"
    await queryRunner.query(`
      ALTER TABLE utilisateurs.utilisateurs DROP CONSTRAINT IF EXISTS "FK_utilisateurs_ecole_ref_id";
      ALTER TABLE utilisateurs.utilisateurs
        ADD CONSTRAINT "FK_utilisateurs_ecole_ref_id"
        FOREIGN KEY ("ecole_id") REFERENCES utilisateurs.ecoles_ref("id") ON DELETE RESTRICT;
    `);

    // B. Dans le schéma "ecoles" : Représentant local des utilisateurs (utilisateurs_ref)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS ecoles.utilisateurs_ref (
        id uuid PRIMARY KEY,
        ecole_id uuid NOT NULL REFERENCES ecoles.ecoles("id") ON DELETE CASCADE,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_ecoles_utilisateurs_ref_ecole_id" ON ecoles.utilisateurs_ref("ecole_id");
    `);

    // Synchronisation initiale des utilisateurs vers ecoles.utilisateurs_ref
    await queryRunner.query(`
      INSERT INTO ecoles.utilisateurs_ref (id, ecole_id, cree_a)
      SELECT id, ecole_id, cree_a FROM utilisateurs.utilisateurs
      ON CONFLICT (id) DO NOTHING;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS ecoles.utilisateurs_ref;
      ALTER TABLE IF EXISTS utilisateurs.utilisateurs DROP CONSTRAINT IF EXISTS "FK_utilisateurs_ecole_ref_id";
      DROP TABLE IF EXISTS utilisateurs.ecoles_ref;

      ALTER TABLE IF EXISTS authentification.refresh_tokens RENAME TO refresh_token;
      ALTER TABLE IF EXISTS authentification.refresh_token SET SCHEMA public;
      ALTER TABLE IF EXISTS utilisateurs.utilisateurs SET SCHEMA public;
      ALTER TABLE IF EXISTS ecoles.ecoles SET SCHEMA public;
    `);
  }
}
