import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** Domaine d'une action tracée (filtre du journal). */
export enum CategorieAudit {
  ECOLES = 'ecoles',
  UTILISATEURS = 'utilisateurs',
  ROLES = 'roles',
  AFFECTATIONS = 'affectations',
  ESPACES = 'espaces',
  DOCUMENTS = 'documents',
  INDEXATION = 'indexation',
  QUOTA = 'quota',
  ACCES = 'acces',
  SIGNALEMENTS = 'signalements',
}

export enum ResultatAudit {
  SUCCES = 'succes',
  /** Action refusée (quota, accès à une source retiré…). */
  REFUS = 'refus',
  /** Action tentée mais échouée (indexation…). */
  ECHEC = 'echec',
}

/**
 * Une ligne du journal d'audit. En AJOUT SEUL : la base refuse toute modification ou suppression,
 * et chaque ligne est chaînée à la précédente par son empreinte (voir la migration 0013).
 */
@Entity({ schema: 'audit', name: 'journal' })
export class EntreeAudit {
  /** Ordre d'écriture : c'est aussi l'ordre de la chaîne d'empreintes. */
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  /** Nom de l'action, en général celui de l'événement (`utilisateur.cree`, `role.updated`…). */
  @Column({ type: 'varchar', length: 80 })
  action: string;

  @Column({ type: 'varchar', length: 30 })
  categorie: CategorieAudit;

  @Column({ type: 'varchar', length: 10, default: ResultatAudit.SUCCES })
  resultat: ResultatAudit;

  /** Personne qui a agi ; null pour une action du système (Worker, recalcul automatique). */
  @Column({ type: 'uuid', nullable: true, name: 'auteur_id' })
  auteur_id: string | null;

  /** École concernée ; null pour une action de portée plateforme. */
  @Column({ type: 'uuid', nullable: true, name: 'ecole_id' })
  ecole_id: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true, name: 'cible_type' })
  cible_type: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true, name: 'cible_id' })
  cible_id: string | null;

  /** Détails utiles (anciennes et nouvelles valeurs, motif…). Jamais de contenu de document. */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  details: Record<string, unknown>;

  @Column({ type: 'char', length: 64, nullable: true, name: 'empreinte_precedente' })
  empreinte_precedente: string | null;

  @Column({ type: 'char', length: 64 })
  empreinte: string;
}
