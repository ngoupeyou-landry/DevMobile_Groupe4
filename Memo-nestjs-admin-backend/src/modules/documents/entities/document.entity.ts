import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
  Index,
} from 'typeorm';
import { DocumentVersion } from './document-version.entity';
import { StatutPublication } from './statuts-document.enum';

/**
 * Un document du corpus. Il appartient à un seul espace ; l'école est recopiée pour filtrer
 * par école dans la requête elle-même.
 */
@Entity({ schema: 'documents', name: 'documents' })
export class DocumentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'espace_id' })
  espace_id: string;

  @Index()
  @Column({ type: 'uuid', name: 'ecole_id' })
  ecole_id: string;

  @Column({ type: 'varchar', length: 255 })
  titre: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  auteur: string | null;

  @Column({ type: 'date', nullable: true, name: 'date_document' })
  date_document: string | null;

  @Column({ type: 'text', array: true, default: () => "'{}'" })
  tags: string[];

  @Column({ type: 'varchar', length: 20, default: StatutPublication.PUBLIE, name: 'statut_publication' })
  statut_publication: StatutPublication;

  /** Dernière version déposée. */
  @Column({ type: 'uuid', nullable: true, name: 'version_courante_id' })
  version_courante_id: string | null;

  /** Version dont les passages sont interrogeables (mise à jour par le RAG à l'activation). */
  @Column({ type: 'uuid', nullable: true, name: 'version_active_id' })
  version_active_id: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'cree_par' })
  cree_par: string | null;

  @Column({ type: 'uuid', nullable: true, name: 'modifie_par' })
  modifie_par: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'supprime_a' })
  supprime_a: Date | null;

  @Column({ type: 'uuid', nullable: true, name: 'supprime_par' })
  supprime_par: string | null;

  @OneToMany(() => DocumentVersion, (v) => v.document)
  versions: DocumentVersion[];

  /** Version courante, chargée par jointure dans les listes (pas une colonne). */
  versionCourante?: DocumentVersion | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}
