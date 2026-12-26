import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Historique des conversations (schéma `rag`), cahier des charges 4.3 et 4.7.
 *
 * Chaque message conserve : la question, la réponse, la date, le modèle, les paramètres utiles,
 * les passages récupérés, les citations affichées (avec la VERSION des documents) et le contexte
 * d'autorisation (espaces accessibles au moment de la réponse).
 * Seule la personne voit ses conversations ; la suppression est logique.
 */
export class RagConversations1710000000010 implements MigrationInterface {
  name = 'RagConversations1710000000010';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS rag;`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS rag.conversations (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        utilisateur_id uuid NOT NULL,
        ecole_id uuid NOT NULL,
        titre character varying(200) NOT NULL,
        supprime_a TIMESTAMP WITH TIME ZONE NULL,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
      );
      CREATE INDEX IF NOT EXISTS "IDX_conversations_utilisateur"
        ON rag.conversations (utilisateur_id, mis_a_jour_a DESC) WHERE supprime_a IS NULL;
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS rag.messages (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        conversation_id uuid NOT NULL REFERENCES rag.conversations(id) ON DELETE CASCADE,
        utilisateur_id uuid NOT NULL,
        ecole_id uuid NOT NULL,
        question text NOT NULL,
        question_recherche text NULL,
        reponse text NULL,
        statut character varying(20) NOT NULL DEFAULT 'en_cours'
          CHECK (statut IN ('en_cours', 'termine', 'interrompu', 'sans_preuve', 'refuse_quota', 'erreur')),
        modele character varying(100) NULL,
        parametres jsonb NOT NULL DEFAULT '{}',
        passages jsonb NOT NULL DEFAULT '[]',
        citations jsonb NOT NULL DEFAULT '[]',
        espaces_accessibles uuid[] NOT NULL DEFAULT '{}',
        erreur text NULL,
        jetons_entree integer NULL,
        jetons_sortie integer NULL,
        duree_ms integer NULL,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        termine_a TIMESTAMP WITH TIME ZONE NULL
      );
      CREATE INDEX IF NOT EXISTS "IDX_messages_conversation" ON rag.messages (conversation_id, cree_a);
      CREATE INDEX IF NOT EXISTS "IDX_messages_utilisateur" ON rag.messages (utilisateur_id, cree_a DESC);
    `);

    await queryRunner.query(`
      ALTER TABLE rag.conversations ENABLE ROW LEVEL SECURITY;
      ALTER TABLE rag.messages ENABLE ROW LEVEL SECURITY;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS rag.messages;
      DROP TABLE IF EXISTS rag.conversations;
    `);
  }
}
