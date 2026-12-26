import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { Attribution } from './attribution.entity';
import { StatutAffectation } from './statut-affectation.enum';

/**
 * Un droit réel : une ligne par triplet (utilisateur, espace, permission).
 * Le contrôle d'accès et le filtre du RAG ne lisent que cette table (et l'état des espaces).
 */
@Entity({ schema: 'affectations', name: 'affectations' })
export class Affectation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', nullable: true, name: 'attribution_id' })
  attribution_id: string | null;

  @ManyToOne(() => Attribution, (a) => a.affectations, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'attribution_id' })
  attribution: Attribution | null;

  @Index()
  @Column({ type: 'uuid', name: 'utilisateur_id' })
  utilisateur_id: string;

  /** NULL pour une permission de portée plateforme. */
  @Index()
  @Column({ type: 'uuid', nullable: true, name: 'espace_id' })
  espace_id: string | null;

  /** Copie de l'école de l'espace (NULL pour la plateforme). */
  @Column({ type: 'uuid', nullable: true, name: 'ecole_id' })
  ecole_id: string | null;

  @Column({ type: 'varchar', length: 50, name: 'permission_code' })
  permission_code: string;

  @Index()
  @Column({ type: 'uuid', nullable: true, name: 'role_source_id' })
  role_source_id: string | null;

  @Column({ type: 'varchar', length: 20, default: StatutAffectation.ACTIVE })
  statut: StatutAffectation;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}
