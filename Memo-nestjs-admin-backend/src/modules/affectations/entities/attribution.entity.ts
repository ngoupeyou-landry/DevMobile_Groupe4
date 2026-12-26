import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { Affectation } from './affectation.entity';
import { StatutAffectation } from './statut-affectation.enum';

export { StatutAffectation };

/**
 * Attribution d'un rôle à une personne. Elle mémorise l'espace choisi pour l'entrée variable
 * et les permissions retirées à la main : un recalcul après `role.updated` ne les rétablit pas
 * (permissions effectives = permissions du rôle − permissions exclues).
 */
@Entity({ schema: 'affectations', name: 'attributions' })
export class Attribution {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'utilisateur_id' })
  utilisateur_id: string;

  /** NULL si le rôle a été supprimé depuis (affectations « sans rôle-source »). */
  @Index()
  @Column({ type: 'uuid', nullable: true, name: 'role_id' })
  role_id: string | null;

  @Column({ type: 'varchar', length: 50, nullable: true, name: 'role_code_systeme' })
  role_code_systeme: string | null;

  /** Copie du nom du rôle, pour l'historique. */
  @Column({ type: 'varchar', length: 150, name: 'role_nom' })
  role_nom: string;

  /** École dans laquelle le rôle s'applique ; NULL pour l'Administrateur plateforme. */
  @Index()
  @Column({ type: 'uuid', nullable: true, name: 'ecole_id' })
  ecole_id: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'espace_variable_id' })
  espace_variable_id: string | null;

  @Column({ type: 'text', array: true, default: () => "'{}'", name: 'permissions_exclues' })
  permissions_exclues: string[];

  @Column({ type: 'varchar', length: 20, default: StatutAffectation.ACTIVE })
  statut: StatutAffectation;

  @Column({ type: 'uuid', nullable: true, name: 'attribuee_par' })
  attribuee_par: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'revoquee_par' })
  revoquee_par: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'revoquee_a' })
  revoquee_a: Date | null;

  @OneToMany(() => Affectation, (a) => a.attribution)
  affectations: Affectation[];

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}
