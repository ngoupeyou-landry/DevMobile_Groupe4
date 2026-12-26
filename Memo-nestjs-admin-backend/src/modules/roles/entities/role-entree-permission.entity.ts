import { Entity, PrimaryColumn, ManyToOne, JoinColumn } from 'typeorm';
import { RoleEntree } from './role-entree.entity';

/** Permission accordée par une entrée de rôle (table `RoleEspacePermission` du document). */
@Entity({ schema: 'roles', name: 'role_entree_permissions' })
export class RoleEntreePermission {
  @PrimaryColumn({ type: 'uuid', name: 'entree_id' })
  entree_id: string;

  @PrimaryColumn({ type: 'varchar', length: 50, name: 'permission_code' })
  permission_code: string;

  @ManyToOne(() => RoleEntree, (entree) => entree.permissions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'entree_id' })
  entree: RoleEntree;
}
