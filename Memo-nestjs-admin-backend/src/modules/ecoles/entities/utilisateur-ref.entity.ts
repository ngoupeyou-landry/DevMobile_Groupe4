import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Ecole } from './ecole.entity';

/**
 * Représentant local de l'utilisateur dans le schéma 'ecoles'.
 * Permet au module ecoles de suivre les utilisateurs rattachés
 * sans dépendance ni requête cross-schéma vers 'utilisateurs'.
 */
@Entity({ schema: 'ecoles', name: 'utilisateurs_ref' })
export class UtilisateurRef {
  @PrimaryColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'ecole_id' })
  ecole_id: string;

  @ManyToOne(() => Ecole, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'ecole_id' })
  ecole: Ecole;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;
}

