import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Module « Rôles et Permissions » (schéma `roles`).
 *
 * - `permissions`            : le catalogue des actions, avec leur portée (espace, école, plateforme).
 * - `roles`                  : les gabarits ; `ecole_id` NULL uniquement pour les deux rôles système.
 * - `role_entrees`           : les entrées d'un rôle (un espace fixe, un espace variable, l'espace
 *                              système `ecole` ou aucun espace pour la plateforme).
 * - `role_entree_permissions`: les permissions de chaque entrée.
 *
 * Le catalogue et les deux rôles système (Administrateur plateforme, Administrateur école) sont
 * créés ici : ce sont les codes que le code vérifie. Le rôle « Parent/invité » est créé pour
 * chaque école existante qui possède déjà son espace `public`.
 */
export class RolesPermissionsSchema1710000000004 implements MigrationInterface {
  name = 'RolesPermissionsSchema1710000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp";`);
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS roles;`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS roles.permissions (
        code character varying(50) PRIMARY KEY,
        libelle character varying(150) NOT NULL,
        description text NULL,
        portee character varying(20) NOT NULL CHECK (portee IN ('espace', 'ecole', 'plateforme')),
        ordre integer NOT NULL DEFAULT 0
      );
    `);

    await queryRunner.query(`
      INSERT INTO roles.permissions (code, libelle, description, portee, ordre) VALUES
        ('interroger', 'Interroger', 'Poser des questions au chat sur les documents de l''espace', 'espace', 1),
        ('alimenter', 'Alimenter', 'Importer et gérer des documents dans l''espace', 'espace', 2),
        ('consulter_historique', 'Consulter l''historique', 'Consulter l''historique des conversations', 'espace', 3),
        ('gerer_utilisateurs', 'Gérer les utilisateurs', 'Créer, modifier, suspendre des comptes et leur attribuer des rôles', 'ecole', 4),
        ('gerer_roles', 'Gérer les rôles', 'Créer et modifier les rôles de l''école', 'ecole', 5),
        ('gerer_espaces', 'Gérer les espaces', 'Construire et modifier l''arbre des espaces de l''école', 'ecole', 6),
        ('gerer_ecoles', 'Gérer les écoles', 'Créer, modifier et désactiver les écoles de la plateforme', 'plateforme', 7)
      ON CONFLICT (code) DO UPDATE
        SET libelle = EXCLUDED.libelle,
            description = EXCLUDED.description,
            portee = EXCLUDED.portee,
            ordre = EXCLUDED.ordre;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS roles.roles (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        ecole_id uuid NULL,
        code_systeme character varying(50) NULL
          CHECK (code_systeme IS NULL OR code_systeme IN ('admin_plateforme', 'admin_ecole', 'parent_invite')),
        nom character varying(150) NOT NULL,
        description text NULL,
        statut character varying(20) NOT NULL DEFAULT 'actif' CHECK (statut IN ('actif', 'archive')),
        cree_par uuid NULL,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "CHK_roles_ecole_obligatoire"
          CHECK (ecole_id IS NOT NULL OR code_systeme IN ('admin_plateforme', 'admin_ecole'))
      );
      CREATE INDEX IF NOT EXISTS "IDX_roles_ecole_id" ON roles.roles(ecole_id);
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_roles_systeme_global"
        ON roles.roles(code_systeme) WHERE ecole_id IS NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_roles_systeme_ecole"
        ON roles.roles(ecole_id, code_systeme) WHERE ecole_id IS NOT NULL AND code_systeme IS NOT NULL;
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_roles_nom_ecole"
        ON roles.roles(COALESCE(ecole_id, '00000000-0000-0000-0000-000000000000'::uuid), LOWER(nom));
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS roles.role_entrees (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        role_id uuid NOT NULL REFERENCES roles.roles(id) ON DELETE CASCADE,
        mode_espace character varying(20) NOT NULL
          CHECK (mode_espace IN ('fixe', 'variable', 'systeme_ecole', 'aucun')),
        espace_id uuid NULL,
        statut character varying(20) NOT NULL DEFAULT 'valide' CHECK (statut IN ('valide', 'invalide')),
        ordre integer NOT NULL DEFAULT 0,
        CONSTRAINT "CHK_role_entrees_espace_fixe"
          CHECK ((mode_espace = 'fixe') = (espace_id IS NOT NULL))
      );
      CREATE INDEX IF NOT EXISTS "IDX_role_entrees_role_id" ON roles.role_entrees(role_id);
      CREATE INDEX IF NOT EXISTS "IDX_role_entrees_espace_id" ON roles.role_entrees(espace_id);
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS roles.role_entree_permissions (
        entree_id uuid NOT NULL REFERENCES roles.role_entrees(id) ON DELETE CASCADE,
        permission_code character varying(50) NOT NULL REFERENCES roles.permissions(code) ON DELETE RESTRICT,
        PRIMARY KEY (entree_id, permission_code)
      );
    `);

    // Rôles système (identifiants fixes pour faciliter l'amorçage et les tests)
    await queryRunner.query(`
      INSERT INTO roles.roles (id, ecole_id, code_systeme, nom, description) VALUES
        ('a0000000-0000-4000-8000-000000000001', NULL, 'admin_plateforme', 'Administrateur plateforme',
         'Toutes les permissions sur toutes les écoles de la plateforme'),
        ('a0000000-0000-4000-8000-000000000002', NULL, 'admin_ecole', 'Administrateur école',
         'Toutes les permissions dans son école de rattachement')
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO roles.role_entrees (id, role_id, mode_espace, espace_id) VALUES
        ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000001', 'aucun', NULL),
        ('b0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000002', 'systeme_ecole', NULL)
      ON CONFLICT (id) DO NOTHING;

      INSERT INTO roles.role_entree_permissions (entree_id, permission_code)
      SELECT 'b0000000-0000-4000-8000-000000000001', code FROM roles.permissions
      ON CONFLICT DO NOTHING;

      INSERT INTO roles.role_entree_permissions (entree_id, permission_code)
      SELECT 'b0000000-0000-4000-8000-000000000002', code FROM roles.permissions WHERE portee <> 'plateforme'
      ON CONFLICT DO NOTHING;
    `);

    // Rôle « Parent/invité » pour chaque école qui possède déjà un espace public
    await queryRunner.query(`
      DO $$
      DECLARE
        esp RECORD;
        nouveau_role uuid;
        nouvelle_entree uuid;
      BEGIN
        IF to_regclass('espaces_documentaires.espaces') IS NULL THEN
          RETURN;
        END IF;
        FOR esp IN
          SELECT id, ecole_id FROM espaces_documentaires.espaces WHERE role_systeme = 'public'
        LOOP
          IF NOT EXISTS (
            SELECT 1 FROM roles.roles WHERE ecole_id = esp.ecole_id AND code_systeme = 'parent_invite'
          ) THEN
            nouveau_role := uuid_generate_v4();
            nouvelle_entree := uuid_generate_v4();
            INSERT INTO roles.roles (id, ecole_id, code_systeme, nom, description)
            VALUES (nouveau_role, esp.ecole_id, 'parent_invite', 'Parent / invité',
                    'Accès en lecture aux documents de l''espace public de l''école');
            INSERT INTO roles.role_entrees (id, role_id, mode_espace, espace_id)
            VALUES (nouvelle_entree, nouveau_role, 'fixe', esp.id);
            INSERT INTO roles.role_entree_permissions (entree_id, permission_code) VALUES
              (nouvelle_entree, 'interroger'),
              (nouvelle_entree, 'consulter_historique');
          END IF;
        END LOOP;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS roles.role_entree_permissions;
      DROP TABLE IF EXISTS roles.role_entrees;
      DROP TABLE IF EXISTS roles.roles;
      DROP TABLE IF EXISTS roles.permissions;
    `);
  }
}
