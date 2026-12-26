import { Entity, PrimaryColumn, Column } from 'typeorm';
import { PorteePermission } from '../../../shared/enums/permission.enum';

/**
 * Catalogue des permissions (créé par migration, en lecture seule pour le portail).
 * Le `code` est la valeur vérifiée par le code : il ne doit jamais être modifié.
 */
@Entity({ schema: 'roles', name: 'permissions' })
export class PermissionEntity {
  @PrimaryColumn({ type: 'varchar', length: 50 })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  libelle: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 20 })
  portee: PorteePermission;

  @Column({ type: 'integer', default: 0 })
  ordre: number;
}
