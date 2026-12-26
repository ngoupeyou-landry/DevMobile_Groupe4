import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { RoleEntree } from './role-entree.entity';

export enum StatutRole {
  ACTIF = 'actif',
  ARCHIVE = 'archive',
}

/**
 * Rôles prédéfinis, repérés par un code et non par leur nom.
 * - admin_plateforme, admin_ecole : rôles globaux (sans école), non modifiables.
 * - parent_invite : créé automatiquement pour chaque école avec son espace public.
 */
export enum CodeSystemeRole {
  ADMIN_PLATEFORME = 'admin_plateforme',
  ADMIN_ECOLE = 'admin_ecole',
  PARENT_INVITE = 'parent_invite',
}

/**
 * Un rôle est un gabarit : des entrées (espace + permissions). Il n'accorde aucun droit ;
 * seules les affectations créées à partir de lui en accordent.
 */
@Entity({ schema: 'roles', name: 'roles' })
export class Role {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** École propriétaire ; NULL uniquement pour les deux rôles d'administration système. */
  @Index()
  @Column({ type: 'uuid', nullable: true, name: 'ecole_id' })
  ecole_id: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'code_systeme' })
  code_systeme: CodeSystemeRole | null;

  @Column({ type: 'varchar', length: 150 })
  nom: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 20, default: StatutRole.ACTIF })
  statut: StatutRole;

  @Column({ type: 'uuid', nullable: true, name: 'cree_par' })
  cree_par: string | null;

  @OneToMany(() => RoleEntree, (entree) => entree.role)
  entrees: RoleEntree[];

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}
