import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum StatutEcole {
  ACTIVE = 'active',
  SUSPENDUE = 'suspendue',
  DESACTIVEE = 'desactivee',
}

export enum ModeDepassement {
  ALERTE = 'alerte',
  BLOCAGE = 'blocage',
}

@Entity({ schema: 'ecoles', name: 'ecoles' })
export class Ecole {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  nom: string;

  @Column({ type: 'varchar', length: 255, nullable: true, name: 'domaine_google' })
  domaine_google: string | null;

  @Column({
    type: 'enum',
    enum: StatutEcole,
    default: StatutEcole.ACTIVE,
  })
  statut: StatutEcole;

  @Column({ type: 'varchar', length: 100, nullable: true })
  region: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  ville: string | null;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true, name: 'logo_url' })
  logo_url: string | null;

  @Column({ type: 'simple-json', nullable: true })
  responsables: string[] | null;

  @Column({ type: 'integer', nullable: true, name: 'quota_questions_mois' })
  quota_questions_mois: number | null;

  @Column({ type: 'integer', default: 80, name: 'seuil_alerte_pct' })
  seuil_alerte_pct: number;

  @Column({
    type: 'enum',
    enum: ModeDepassement,
    default: ModeDepassement.ALERTE,
    name: 'mode_depassement',
  })
  mode_depassement: ModeDepassement;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}
