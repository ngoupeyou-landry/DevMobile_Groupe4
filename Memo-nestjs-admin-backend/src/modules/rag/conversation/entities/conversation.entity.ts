import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/** Une conversation : une suite de questions d'UNE personne. */
@Entity({ schema: 'rag', name: 'conversations' })
export class ConversationEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'utilisateur_id' })
  utilisateur_id: string;

  /** École de rattachement de la personne, pour l'isolation et les statistiques. */
  @Column({ type: 'uuid', name: 'ecole_id' })
  ecole_id: string;

  @Column({ type: 'varchar', length: 200 })
  titre: string;

  @Column({ type: 'timestamptz', nullable: true, name: 'supprime_a' })
  supprime_a: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}
