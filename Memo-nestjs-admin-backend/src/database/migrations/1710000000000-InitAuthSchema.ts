import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitAuthSchema1710000000000 implements MigrationInterface {
  name = 'InitAuthSchema1710000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ecoles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "nom" character varying(255) NOT NULL,
        "domaine_google" character varying(255),
        "cree_a" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "mis_a_jour_a" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ecoles_id" PRIMARY KEY ("id")
      );
    `);

    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE "statut_utilisateur_enum" AS ENUM('invite', 'actif', 'suspendu');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "utilisateurs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "email" character varying(255) NOT NULL,
        "nom" character varying(255) NOT NULL DEFAULT '',
        "prenom" character varying(255),
        "ecole_id" uuid NOT NULL,
        "statut" "statut_utilisateur_enum" NOT NULL DEFAULT 'invite',
        "google_sub" character varying(255),
        "mot_de_passe_hash" character varying(255),
        "cree_a" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "mis_a_jour_a" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_utilisateurs_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_utilisateurs_email" UNIQUE ("email"),
        CONSTRAINT "UQ_utilisateurs_google_sub" UNIQUE ("google_sub"),
        CONSTRAINT "FK_utilisateurs_ecole_id" FOREIGN KEY ("ecole_id") REFERENCES "ecoles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      );
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "refresh_token" (
        "id" uuid NOT NULL,
        "utilisateur_id" uuid NOT NULL,
        "secret_hash" character varying(255) NOT NULL,
        "expire_a" TIMESTAMP WITH TIME ZONE NOT NULL,
        "cree_a" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "revoque_a" TIMESTAMP WITH TIME ZONE,
        CONSTRAINT "PK_refresh_token_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_refresh_token_utilisateur_id" FOREIGN KEY ("utilisateur_id") REFERENCES "utilisateurs"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      );
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_refresh_token_utilisateur_id" ON "refresh_token" ("utilisateur_id");
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_refresh_token_expire_a" ON "refresh_token" ("expire_a");
    `);

    await queryRunner.query(`
      ALTER TABLE "refresh_token" ENABLE ROW LEVEL SECURITY;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "refresh_token";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "utilisateurs";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "statut_utilisateur_enum";`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ecoles";`);
  }
}
