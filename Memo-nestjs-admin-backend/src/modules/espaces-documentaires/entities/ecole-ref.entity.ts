import {
  Entity,
  PrimaryColumn,
  Column,
  UpdateDateColumn,
} from 'typeorm';

/**
 * Représentant local de l'école dans le schéma 'espaces_documentaires'.
 * Isole les espaces documentaires du schéma 'ecoles'.
 */
@Entity({ schema: 'espaces_documentaires', name: 'ecoles_ref' })
export class EcoleRef {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  nom: string;

  @Column({ type: 'varchar', length: 50, default: 'active' })
  statut: string;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}

