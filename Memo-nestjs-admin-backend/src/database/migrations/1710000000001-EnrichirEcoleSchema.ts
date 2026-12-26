import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnrichirEcoleSchema1710000000001 implements MigrationInterface {
  name = 'EnrichirEcoleSchema1710000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "statut_ecole_enum" AS ENUM('active', 'suspendue', 'desactivee');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "mode_depassement_enum" AS ENUM('alerte', 'blocage');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      ALTER TABLE "ecoles"
      ADD COLUMN IF NOT EXISTS "statut" "statut_ecole_enum" NOT NULL DEFAULT 'active',
      ADD COLUMN IF NOT EXISTS "region" character varying(100),
      ADD COLUMN IF NOT EXISTS "ville" character varying(100),
      ADD COLUMN IF NOT EXISTS "description" text,
      ADD COLUMN IF NOT EXISTS "logo_url" character varying(500),
      ADD COLUMN IF NOT EXISTS "responsables" text,
      ADD COLUMN IF NOT EXISTS "quota_questions_mois" integer,
      ADD COLUMN IF NOT EXISTS "seuil_alerte_pct" integer NOT NULL DEFAULT 80,
      ADD COLUMN IF NOT EXISTS "mode_depassement" "mode_depassement_enum" NOT NULL DEFAULT 'alerte';
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "ecoles"
      DROP COLUMN IF EXISTS "mode_depassement",
      DROP COLUMN IF EXISTS "seuil_alerte_pct",
      DROP COLUMN IF EXISTS "quota_questions_mois",
      DROP COLUMN IF EXISTS "responsables",
      DROP COLUMN IF EXISTS "logo_url",
      DROP COLUMN IF EXISTS "description",
      DROP COLUMN IF EXISTS "ville",
      DROP COLUMN IF EXISTS "region",
      DROP COLUMN IF EXISTS "statut";
    `);
    await queryRunner.query(`DROP TYPE IF EXISTS "mode_depassement_enum";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "statut_ecole_enum";`);
  }
}

