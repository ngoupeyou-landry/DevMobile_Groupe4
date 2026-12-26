import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';
import { CitationConservee, PassageConserve, StatutMessage } from './statut-message.enum';

/**
 * Un échange : la question et sa réponse, avec tout ce qui permet de l'expliquer plus tard
 * (cahier des charges 4.3 et 4.7, README RAG règle 7).
 */
@Entity({ schema: 'rag', name: 'messages' })
export class MessageEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid', name: 'conversation_id' })
  conversation_id: string;

  @Column({ type: 'uuid', name: 'utilisateur_id' })
  utilisateur_id: string;

  @Column({ type: 'uuid', name: 'ecole_id' })
  ecole_id: string;

  @Column({ type: 'text' })
  question: string;

  /** Question réécrite pour la recherche, quand elle dépendait des échanges précédents. */
  @Column({ type: 'text', nullable: true, name: 'question_recherche' })
  question_recherche: string | null;

  @Column({ type: 'text', nullable: true })
  reponse: string | null;

  @Column({ type: 'varchar', length: 20, default: StatutMessage.EN_COURS })
  statut: StatutMessage;

  @Column({ type: 'varchar', length: 100, nullable: true })
  modele: string | null;

  /** Paramètres utiles : reranker utilisé, seuil, nombre de passages, température, durées… */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  parametres: Record<string, unknown>;

  /** Passages transmis au modèle (avec version et page). */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  passages: PassageConserve[];

  /** Passages réellement cités dans la réponse validée. */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  citations: CitationConservee[];

  /** Contexte d'autorisation : espaces accessibles au moment de la réponse. */
  @Column({ type: 'uuid', array: true, default: () => "'{}'", name: 'espaces_accessibles' })
  espaces_accessibles: string[];

  @Column({ type: 'text', nullable: true })
  erreur: string | null;

  @Column({ type: 'integer', nullable: true, name: 'jetons_entree' })
  jetons_entree: number | null;

  @Column({ type: 'integer', nullable: true, name: 'jetons_sortie' })
  jetons_sortie: number | null;

  @Column({ type: 'integer', nullable: true, name: 'duree_ms' })
  duree_ms: number | null;

  /** Identifiant donné par l'application à une question posée hors ligne (envoi idempotent). */
  @Column({ type: 'uuid', nullable: true, name: 'id_client' })
  id_client: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'cree_a' })
  cree_a: Date;

  @Column({ type: 'timestamptz', nullable: true, name: 'termine_a' })
  termine_a: Date | null;
}
