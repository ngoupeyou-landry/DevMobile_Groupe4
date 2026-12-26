import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity({ schema: 'espaces_documentaires', name: 'types_espace' })
export class TypeEspace {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', nullable: true, name: 'ecole_id' })
  ecole_id: string | null;

  @Column({ type: 'varchar', length: 100 })
  nom: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  icone: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true })
  couleur: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;
}

