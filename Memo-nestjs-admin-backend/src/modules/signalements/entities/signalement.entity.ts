import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { ContexteMessageSignale } from '../../rag';

/** Ce que la personne reproche à la réponse. */
export enum MotifSignalement {
  /** L'information donnée est fausse. */
  REPONSE_FAUSSE = 'reponse_fausse',
  /** La source citée ne dit pas ce que la réponse affirme, ou n'est pas la bonne. */
  SOURCE_INCORRECTE = 'source_incorrecte',
  /** Il manque une partie importante de la réponse. */
  REPONSE_INCOMPLETE = 'reponse_incomplete',
  /** Document périmé (ancienne version, information plus valable). */
  DOCUMENT_PERIME = 'document_perime',
  /** Contenu inadapté ou choquant. */
  INADAPTEE = 'inadaptee',
  AUTRE = 'autre',
}

export enum StatutSignalement {
  NOUVEAU = 'nouveau',
  EN_COURS = 'en_cours',
  /** Corrigé (document remplacé, dépublié…) ou pris en compte. */
  TRAITE = 'traite',
  /** Examiné, sans suite (la réponse était juste). */
  REJETE = 'rejete',
}

@Entity({ schema: 'signalements', name: 'signalements' })
export class Signalement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** École du message signalé : supervision par l'Administrateur école. */
  @Column({ type: 'uuid', name: 'ecole_id' })
  ecole_id: string;

  @Column({ type: 'uuid', name: 'utilisateur_id' })
  utilisateur_id: string;

  @Column({ type: 'uuid', name: 'message_id' })
  message_id: string;

  @Column({ type: 'uuid', name: 'conversation_id' })
  conversation_id: string;

  @Column({ type: 'varchar', length: 30 })
  motif: MotifSignalement;

  @Column({ type: 'text', nullable: true })
  commentaire: string | null;

  @Column({ type: 'varchar', length: 20, default: StatutSignalement.NOUVEAU })
  statut: StatutSignalement;

  /** Copie figée de la réponse et de ses sources au moment du signalement. */
  @Column({ type: 'jsonb' })
  contexte: ContexteMessageSignale;

  @Column({ type: 'uuid', nullable: true, name: 'traite_par' })
  traite_par: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'traite_a' })
  traite_a: Date | null;

  /** Note interne de l'administrateur (ce qui a été fait). */
  @Column({ type: 'text', nullable: true, name: 'note_traitement' })
  note_traitement: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}
