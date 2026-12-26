import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Signalements de réponses (cahier EF-ET-08, supervision par école EF-AE-07).
 *
 * Un signalement vise un MESSAGE du chat. Le `contexte` est une copie figée de ce que le RAG
 * a fourni au moment du signalement (question, réponse, passages, citations, VERSION des
 * documents) : l'administrateur voit exactement ce que l'IA a lu, même si le document a changé
 * depuis. Une même personne ne signale qu'une fois le même message.
 */
export class Signalements1710000000014 implements MigrationInterface {
  name = 'Signalements1710000000014';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SCHEMA IF NOT EXISTS signalements;`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS signalements.signalements (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        ecole_id uuid NOT NULL,
        utilisateur_id uuid NOT NULL,
        message_id uuid NOT NULL,
        conversation_id uuid NOT NULL,
        motif character varying(30) NOT NULL,
        commentaire text NULL,
        statut character varying(20) NOT NULL DEFAULT 'nouveau',
        contexte jsonb NOT NULL,
        traite_par uuid NULL,
        traite_a TIMESTAMP WITH TIME ZONE NULL,
        note_traitement text NULL,
        cree_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        mis_a_jour_a TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_signalement_message_utilisateur" UNIQUE (message_id, utilisateur_id)
      );
      CREATE INDEX IF NOT EXISTS "IDX_signalements_ecole" ON signalements.signalements (ecole_id, statut, cree_a DESC);
      CREATE INDEX IF NOT EXISTS "IDX_signalements_utilisateur" ON signalements.signalements (utilisateur_id, cree_a DESC);
    `);
    await queryRunner.query(`ALTER TABLE signalements.signalements ENABLE ROW LEVEL SECURITY;`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS signalements.signalements;`);
    await queryRunner.query(`DROP SCHEMA IF EXISTS signalements;`);
  }
}
