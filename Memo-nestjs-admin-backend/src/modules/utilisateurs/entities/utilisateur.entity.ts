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
import { EcoleRef } from './ecole-ref.entity';

export enum StatutUtilisateur {
  INVITE = 'invite',
  ACTIF = 'actif',
  SUSPENDU = 'suspendu',
}

@Entity({ schema: 'utilisateurs', name: 'utilisateurs' })
export class Utilisateur {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255, unique: true })
  email: string;

  @Column({ type: 'varchar', length: 255, default: '' })
  nom: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  prenom: string | null;

  @Column({ type: 'uuid', name: 'ecole_id' })
  ecole_id: string;

  @ManyToOne(() => EcoleRef, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'ecole_id' })
  ecole: EcoleRef;

  @Column({
    type: 'enum',
    enum: StatutUtilisateur,
    default: StatutUtilisateur.INVITE,
  })
  statut: StatutUtilisateur;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 255, nullable: true, unique: true, name: 'google_sub' })
  google_sub: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true, select: false, name: 'mot_de_passe_hash' })
  mot_de_passe_hash: string | null;

  /**
   * Compte créé avec une adresse hors du domaine Google de l'école, après confirmation
   * explicite d'un administrateur. Le domaine n'est alors pas contrôlé à la connexion.
   */
  @Column({ type: 'boolean', default: false, name: 'hors_domaine' })
  hors_domaine: boolean;

  @Column({ type: 'uuid', nullable: true, name: 'hors_domaine_confirme_par' })
  hors_domaine_confirme_par: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'hors_domaine_confirme_a' })
  hors_domaine_confirme_a: Date | null;

  @Column({ type: 'uuid', nullable: true, name: 'cree_par' })
  cree_par: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'derniere_connexion_a' })
  derniere_connexion_a: Date | null;

  /** Suppression logique : le compte n'apparaît plus et ne peut plus se connecter. */
  @Column({ type: 'timestamptz', nullable: true, name: 'supprime_a' })
  supprime_a: Date | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}
