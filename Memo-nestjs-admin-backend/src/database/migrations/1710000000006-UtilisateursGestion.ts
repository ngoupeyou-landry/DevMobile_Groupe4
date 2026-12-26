import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Module « Utilisateurs » : colonnes nécessaires à la gestion des comptes depuis le portail.
 *
 * - `hors_domaine` (+ auteur et date de confirmation) : compte créé avec une adresse hors du
 *   domaine Google de l'école, après confirmation explicite (README Écoles, 6.2 et 6.3).
 * - `cree_par`, `derniere_connexion_a` : informations affichées dans le portail.
 * - `supprime_a` : suppression logique ; la ligne est conservée pour l'historique.
 */
export class UtilisateursGestion1710000000006 implements MigrationInterface {
  name = 'UtilisateursGestion1710000000006';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE utilisateurs.utilisateurs
        ADD COLUMN IF NOT EXISTS hors_domaine boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS hors_domaine_confirme_par uuid NULL,
        ADD COLUMN IF NOT EXISTS hors_domaine_confirme_a TIMESTAMP WITH TIME ZONE NULL,
        ADD COLUMN IF NOT EXISTS cree_par uuid NULL,
        ADD COLUMN IF NOT EXISTS derniere_connexion_a TIMESTAMP WITH TIME ZONE NULL,
        ADD COLUMN IF NOT EXISTS supprime_a TIMESTAMP WITH TIME ZONE NULL;
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_utilisateurs_ecole_statut"
        ON utilisateurs.utilisateurs(ecole_id, statut);
      CREATE INDEX IF NOT EXISTS "IDX_utilisateurs_nom"
        ON utilisateurs.utilisateurs(LOWER(nom));
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS utilisateurs."IDX_utilisateurs_nom";
      DROP INDEX IF EXISTS utilisateurs."IDX_utilisateurs_ecole_statut";
      ALTER TABLE utilisateurs.utilisateurs
        DROP COLUMN IF EXISTS supprime_a,
        DROP COLUMN IF EXISTS derniere_connexion_a,
        DROP COLUMN IF EXISTS cree_par,
        DROP COLUMN IF EXISTS hors_domaine_confirme_a,
        DROP COLUMN IF EXISTS hors_domaine_confirme_par,
        DROP COLUMN IF EXISTS hors_domaine;
    `);
  }
}
