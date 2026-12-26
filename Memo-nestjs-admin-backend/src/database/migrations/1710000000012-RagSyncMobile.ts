import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Synchronisation mobile (README RAG 6.6, EF-TT-04).
 *
 * `id_client` : identifiant choisi par l'application pour une question posée hors ligne.
 * Unique par personne : si l'envoi de la file est répété (réseau coupé pendant la réponse),
 * la question n'est ni traitée, ni décomptée deux fois.
 */
export class RagSyncMobile1710000000012 implements MigrationInterface {
  name = 'RagSyncMobile1710000000012';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE rag.messages ADD COLUMN IF NOT EXISTS id_client uuid NULL;`);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_messages_utilisateur_id_client"
        ON rag.messages (utilisateur_id, id_client) WHERE id_client IS NOT NULL;
    `);
    // Synchronisation différentielle de l'historique : « ce qui a changé depuis »
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_conversations_sync"
        ON rag.conversations (utilisateur_id, mis_a_jour_a);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS rag."IDX_conversations_sync";`);
    await queryRunner.query(`DROP INDEX IF EXISTS rag."UQ_messages_utilisateur_id_client";`);
    await queryRunner.query(`ALTER TABLE rag.messages DROP COLUMN IF EXISTS id_client;`);
  }
}
