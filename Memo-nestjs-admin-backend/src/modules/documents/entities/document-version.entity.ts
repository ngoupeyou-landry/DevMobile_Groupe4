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
import { DocumentEntity } from './document.entity';
import { EtapeTraitement, StatutTraitement } from './statuts-document.enum';

/**
 * Un fichier déposé pour un document. C'est aussi un élément de la file de traitement
 * lue par le Worker du RAG (réservation par `FOR UPDATE SKIP LOCKED`).
 */
@Entity({ schema: 'documents', name: 'versions' })
export class DocumentVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'document_id' })
  document_id: string;

  @ManyToOne(() => DocumentEntity, (d) => d.versions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'document_id' })
  document: DocumentEntity;

  @Column({ type: 'integer' })
  numero: number;

  @Column({ type: 'varchar', length: 255, name: 'nom_fichier' })
  nom_fichier: string;

  @Column({ type: 'varchar', length: 100, name: 'type_mime' })
  type_mime: string;

  @Column({
    type: 'bigint',
    name: 'taille_octets',
    transformer: { to: (v: number) => v, from: (v: string | number) => Number(v) },
  })
  taille_octets: number;

  @Column({ type: 'char', length: 64, name: 'empreinte_sha256' })
  empreinte_sha256: string;

  @Column({ type: 'varchar', length: 500, name: 'chemin_stockage' })
  chemin_stockage: string;

  @Column({ type: 'text', nullable: true })
  commentaire: string | null;

  @Column({ type: 'varchar', length: 20, default: StatutTraitement.EN_ATTENTE, name: 'statut_traitement' })
  statut_traitement: StatutTraitement;

  @Column({ type: 'varchar', length: 20, nullable: true })
  etape: EtapeTraitement | null;

  @Column({ type: 'integer', default: 0 })
  tentatives: number;

  @Column({ type: 'timestamptz', nullable: true, name: 'reserve_a' })
  reserve_a: Date | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'disponible_a' })
  disponible_a: Date | null;

  @Column({ type: 'text', nullable: true, name: 'derniere_erreur' })
  derniere_erreur: string | null;

  @Column({ type: 'timestamptz', nullable: true, name: 'traite_a' })
  traite_a: Date | null;

  @Column({ type: 'uuid', nullable: true, name: 'depose_par' })
  depose_par: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @UpdateDateColumn({ type: 'timestamptz', name: 'mis_a_jour_a' })
  mis_a_jour_a: Date;
}
