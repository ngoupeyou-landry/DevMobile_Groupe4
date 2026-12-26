import {
  Entity,
  PrimaryColumn,
  Column,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Représentant local de l'école dans le schéma 'utilisateurs'.
 * Permet au module utilisateurs d'isoler son stockage et ses jointures
 * sans dépendance ni couplage vers le schéma 'ecoles'.
 */
@Entity({ schema: 'utilisateurs', name: 'ecoles_ref' })
export class EcoleRef {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  nom: string;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'domaine_google' })
  domaine_google: string | null;

  @Column({ type: 'varchar', length: 50, default: 'active' })
  statut: string;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}

