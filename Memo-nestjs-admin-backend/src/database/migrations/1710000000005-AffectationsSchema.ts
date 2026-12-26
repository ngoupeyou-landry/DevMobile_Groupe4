import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Module « Affectations » (schéma `affectations`).
 *
 * - `attributions` : l'attribution d'un rôle à une personne. Elle mémorise l'espace choisi pour
 *   l'entrée variable et les permissions retirées à la main, pour que le recalcul après
 *   `role.updated` ne les rétablisse jamais.
 * - `affectations` : les droits réels, une ligne par triplet (utilisateur, espace, permission).
 *   `espace_id` est NULL pour les permissions de portée plateforme.
 *
 * Statuts : `active`, `suspendue` (compte suspendu, rétablie à la réactivation), `revoquee`
 * (retrait volontaire, jamais rétablie) et `invalidee` (recalcul impossible).
 */
export class AffectationsSchema1710000000005 implements MigrationInterface {
  name = 'AffectationsSchema1710000000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS affectations;`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS affectations.attributions (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        utilisateur_id uuid NOT NULL,
        role_id uuid NULL,
        role_code_systeme character varying(50) NULL,
        role_nom character varying(150) NOT NULL,
        ecole_id uuid NULL,
        espace_variable_id uuid NULL,
        permissions_exclues text[] NOT NULL DEFAULT '{}',
        statut character varying(20) NOT NULL DEFAULT 'active'
          CHECK (statut IN ('active', 'suspendue', 'revoquee', 'invalidee')),
        attribuee_par uuid NULL,
        revoquee_par uuid NULL,
        revoquee_a TIMESTAMP WITH TIME ZONE NULL,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_attributions_utilisateur" ON affectations.attributions(utilisateur_id);
      CREATE INDEX IF NOT EXISTS "IDX_attributions_role" ON affectations.attributions(role_id);
      CREATE INDEX IF NOT EXISTS "IDX_attributions_ecole" ON affectations.attributions(ecole_id);
      CREATE INDEX IF NOT EXISTS "IDX_attributions_statut" ON affectations.attributions(statut);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS affectations.affectations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        attribution_id uuid NULL REFERENCES affectations.attributions(id) ON DELETE SET NULL,
        utilisateur_id uuid NOT NULL,
        espace_id uuid NULL,
        ecole_id uuid NULL,
        permission_code character varying(50) NOT NULL,
        role_source_id uuid NULL,
        statut character varying(20) NOT NULL DEFAULT 'active'
          CHECK (statut IN ('active', 'suspendue', 'revoquee', 'invalidee')),
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_affectations_utilisateur_statut"
        ON affectations.affectations(utilisateur_id, statut);
      CREATE INDEX IF NOT EXISTS "IDX_affectations_espace" ON affectations.affectations(espace_id);
      CREATE INDEX IF NOT EXISTS "IDX_affectations_attribution" ON affectations.affectations(attribution_id);
      CREATE INDEX IF NOT EXISTS "IDX_affectations_role_source" ON affectations.affectations(role_source_id);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS affectations.affectations;
      DROP TABLE IF EXISTS affectations.attributions;
    `);
  }
}
