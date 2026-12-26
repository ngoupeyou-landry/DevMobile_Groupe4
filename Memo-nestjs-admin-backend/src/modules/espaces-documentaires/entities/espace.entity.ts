import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { EcoleRef } from './ecole-ref.entity';
import { TypeEspace } from './type-espace.entity';
import { DocumentRef } from './document-ref.entity';

export enum StatutEspace {
  ACTIF = 'actif',
  INACTIF = 'inactif',
}

export enum RoleSystemeEspace {
  PUBLIC = 'public',
  ECOLE = 'ecole',
}

@Entity({ schema: 'espaces_documentaires', name: 'espaces' })
export class Espace {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'ecole_id' })
  ecole_id: string;

  @ManyToOne(() => EcoleRef, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ecole_id' })
  ecole: EcoleRef;

  @Index()
  @Column({ type: 'uuid', nullable: true, name: 'parent_id' })
  parent_id: string | null;

  @ManyToOne(() => Espace, (espace) => espace.enfants, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({ name: 'parent_id' })
  parent: Espace | null;

  @OneToMany(() => Espace, (espace) => espace.parent)
  enfants: Espace[];

  @Column({ type: 'uuid', nullable: true, name: 'type_id' })
  type_id: string | null;

  @ManyToOne(() => TypeEspace, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'type_id' })
  type: TypeEspace | null;

  @Index()
  @Column({ type: 'varchar', length: 50, nullable: true, name: 'role_systeme' })
  role_systeme: string | null;

  @Column({ type: 'varchar', length: 255 })
  nom: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Index()
  @Column({
    type: 'enum',
    enum: StatutEspace,
    default: StatutEspace.ACTIF,
  })
  statut: StatutEspace;

  @Column({ type: 'varchar', length: 50, default: 'interne' })
  confidentialite: string;

  @Column({ type: 'integer', default: 0 })
  ordre: number;

  @OneToMany(() => DocumentRef, (doc) => doc.espace)
  documents: DocumentRef[];

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}

