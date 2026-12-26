import {
  Entity,
  PrimaryColumn,
  Column,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity({ schema: 'authentification', name: 'refresh_tokens' })
export class RefreshToken {
  @PrimaryColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'utilisateur_id' })
  utilisateur_id: string;

  @Column({ type: 'varchar', length: 255, name: 'secret_hash' })
  secret_hash: string;

  @Index()
  @Column({ type: 'timestamptz', name: 'expire_a' })
  expire_a: Date;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @Column({ type: 'timestamptz', nullable: true, name: 'revoque_a' })
  revoque_a: Date | null;
}
