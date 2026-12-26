import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from 'typeorm';
import { Role } from './role.entity';
import { RoleEntreePermission } from './role-entree-permission.entity';

/**
 * Où s'applique une entrée de rôle :
 * - fixe          : un espace précis de l'école du rôle ;
 * - variable      : l'espace est choisi au moment de l'attribution du rôle à une personne ;
 * - systeme_ecole : l'espace système `ecole` de l'école de rattachement (Administrateur école) ;
 * - aucun         : pas d'espace (permissions de portée plateforme, Administrateur plateforme).
 */
export enum ModeEspace {
  FIXE = 'fixe',
  VARIABLE = 'variable',
  SYSTEME_ECOLE = 'systeme_ecole',
  AUCUN = 'aucun',
}

/** `invalide` : l'espace de l'entrée a été supprimé alors que des affectations en dépendaient. */
export enum StatutEntree {
  VALIDE = 'valide',
  INVALIDE = 'invalide',
}

@Entity({ schema: 'roles', name: 'role_entrees' })
export class RoleEntree {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'role_id' })
  role_id: string;

  @ManyToOne(() => Role, (role) => role.entrees, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'role_id' })
  role: Role;

  @Column({ type: 'varchar', length: 20, name: 'mode_espace' })
  mode_espace: ModeEspace;

  @Index()
  @Column({ type: 'uuid', nullable: true, name: 'espace_id' })
  espace_id: string | null;

  @Column({ type: 'varchar', length: 20, default: StatutEntree.VALIDE })
  statut: StatutEntree;

  @Column({ type: 'integer', default: 0 })
  ordre: number;

  @OneToMany(() => RoleEntreePermission, (p) => p.entree)
  permissions: RoleEntreePermission[];
}
