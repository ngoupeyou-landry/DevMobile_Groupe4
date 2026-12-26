import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Espace } from './espace.entity';

@Entity({ schema: 'espaces_documentaires', name: 'documents_ref' })
export class DocumentRef {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'espace_id' })
  espace_id: string;

  @ManyToOne(() => Espace, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'espace_id' })
  espace: Espace;

  @Column({ type: 'varchar', length: 255 })
  nom: string;

  @Column({ type: 'bigint', default: 0, name: 'taille_octets' })
  taille_octets: number;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;
}

