import { MigrationInterface, QueryRunner } from 'typeorm';

export class EspacesDocumentairesSchema1710000000003 implements MigrationInterface {
  name = 'EspacesDocumentairesSchema1710000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. Schéma PostgreSQL dédié
    await queryRunner.query(`
      CREATE SCHEMA IF NOT EXISTS espaces_documentaires;
    `);

    // 2. Types Enum
    await queryRunner.query(`
      DO $$ BEGIN
        CREATE TYPE espaces_documentaires.statut_espace_enum AS ENUM('actif', 'inactif');
      EXCEPTION
        WHEN duplicate_object THEN null;
      END $$;
    `);

    // 3. Représentant local des écoles dans le schéma 'espaces_documentaires'
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS espaces_documentaires.ecoles_ref (
        id uuid PRIMARY KEY,
        nom character varying(255) NOT NULL,
        statut character varying(50) NOT NULL DEFAULT 'active',
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
    `);

    // Synchronisation initiale des écoles existantes
    await queryRunner.query(`
      INSERT INTO espaces_documentaires.ecoles_ref (id, nom, statut)
      SELECT id, nom, statut::text FROM ecoles.ecoles
      ON CONFLICT (id) DO UPDATE 
        SET nom = EXCLUDED.nom,
            statut = EXCLUDED.statut,
            mis_a_jour_a = now();
    `);

    // 4. Catalogue des types d'espaces (libellés d'organisation)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS espaces_documentaires.types_espace (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        ecole_id uuid NULL,
        nom character varying(100) NOT NULL,
        icone character varying(50) NULL,
        couleur character varying(50) NULL,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_types_espace_ecole_id" ON espaces_documentaires.types_espace(ecole_id);
    `);

    // Insertion des types standards globaux (Weave style)
    await queryRunner.query(`
      INSERT INTO espaces_documentaires.types_espace (id, nom, icone, couleur) VALUES
        ('11111111-1111-1111-1111-111111111101', 'Écoles', 'school', '#3b82f6'),
        ('11111111-1111-1111-1111-111111111102', 'Administration', 'settings', '#10b981'),
        ('11111111-1111-1111-1111-111111111103', 'Ressources', 'book-open', '#8b5cf6'),
        ('11111111-1111-1111-1111-111111111104', 'Projets', 'lightbulb', '#f97316'),
        ('11111111-1111-1111-1111-111111111105', 'Communication', 'megaphone', '#06b6d4'),
        ('11111111-1111-1111-1111-111111111106', 'Groupe', 'folder', '#6366f1'),
        ('11111111-1111-1111-1111-111111111107', 'Classe', 'users', '#ec4899')
      ON CONFLICT (id) DO NOTHING;
    `);

    // 5. Table principale des espaces documentaires
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS espaces_documentaires.espaces (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        ecole_id uuid NOT NULL REFERENCES espaces_documentaires.ecoles_ref(id) ON DELETE CASCADE,
        parent_id uuid NULL REFERENCES espaces_documentaires.espaces(id) ON DELETE RESTRICT,
        type_id uuid NULL REFERENCES espaces_documentaires.types_espace(id) ON DELETE SET NULL,
        role_systeme character varying(50) NULL,
        nom character varying(255) NOT NULL,
        description text NULL,
        statut espaces_documentaires.statut_espace_enum NOT NULL DEFAULT 'actif',
        confidentialite character varying(50) NOT NULL DEFAULT 'interne',
        ordre integer NOT NULL DEFAULT 0,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_espaces_ecole_id" ON espaces_documentaires.espaces(ecole_id);
      CREATE INDEX IF NOT EXISTS "IDX_espaces_parent_id" ON espaces_documentaires.espaces(parent_id);
      CREATE INDEX IF NOT EXISTS "IDX_espaces_role_systeme" ON espaces_documentaires.espaces(role_systeme);
      CREATE INDEX IF NOT EXISTS "IDX_espaces_statut" ON espaces_documentaires.espaces(statut);
    `);

    // 6. Table de projection / représentant des documents dans l'espace
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS espaces_documentaires.documents_ref (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        espace_id uuid NOT NULL REFERENCES espaces_documentaires.espaces(id) ON DELETE CASCADE,
        nom character varying(255) NOT NULL,
        taille_octets bigint NOT NULL DEFAULT 0,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_espaces_documents_ref_espace_id" ON espaces_documentaires.documents_ref(espace_id);
    `);

    // 7. Initialisation automatique des deux espaces système pour chaque école existante :
    //    - Espace 'public' (racine, parent_id = NULL)
    //    - Espace 'ecole' (enfant direct du public)
    await queryRunner.query(`
      DO $$
      DECLARE
        ecole_rec RECORD;
        public_id uuid;
        ecole_space_id uuid;
      BEGIN
        FOR ecole_rec IN SELECT id, nom FROM espaces_documentaires.ecoles_ref LOOP
          -- Vérifier si l'espace public existe déjà
          SELECT id INTO public_id 
          FROM espaces_documentaires.espaces 
          WHERE ecole_id = ecole_rec.id AND role_systeme = 'public';

          IF public_id IS NULL THEN
            public_id := uuid_generate_v4();
            INSERT INTO espaces_documentaires.espaces (
              id, ecole_id, parent_id, role_systeme, nom, description, statut, confidentialite
            ) VALUES (
              public_id, ecole_rec.id, NULL, 'public', 
              'Public ' || ecole_rec.nom, 
              'Espace documentaire public partagé avec les parents et invités', 
              'actif', 'public'
            );
          END IF;

          -- Vérifier si l'espace école existe déjà
          SELECT id INTO ecole_space_id 
          FROM espaces_documentaires.espaces 
          WHERE ecole_id = ecole_rec.id AND role_systeme = 'ecole';

          IF ecole_space_id IS NULL THEN
            ecole_space_id := uuid_generate_v4();
            INSERT INTO espaces_documentaires.espaces (
              id, ecole_id, parent_id, role_systeme, nom, description, statut, confidentialite, type_id
            ) VALUES (
              ecole_space_id, ecole_rec.id, public_id, 'ecole', 
              ecole_rec.nom, 
              'Espace documentaire principal de l’établissement', 
              'actif', 'interne', '11111111-1111-1111-1111-111111111101'
            );
          END IF;
        END LOOP;
      END $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS espaces_documentaires.documents_ref;
      DROP TABLE IF EXISTS espaces_documentaires.espaces;
      DROP TABLE IF EXISTS espaces_documentaires.types_espace;
      DROP TABLE IF EXISTS espaces_documentaires.ecoles_ref;
      DROP TYPE IF EXISTS espaces_documentaires.statut_espace_enum;
      DROP SCHEMA IF EXISTS espaces_documentaires CASCADE;
    `);
  }
}

