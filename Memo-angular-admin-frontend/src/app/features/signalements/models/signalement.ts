/** Modèles des signalements de réponses (supervision dans le portail). */

export type MotifSignalement =
  | 'reponse_fausse'
  | 'source_incorrecte'
  | 'reponse_incomplete'
  | 'document_perime'
  | 'inadaptee'
  | 'autre';

export type StatutSignalement = 'nouveau' | 'en_cours' | 'traite' | 'rejete';

export type EtatSource = 'disponible' | 'supprime' | 'depublie' | 'introuvable';

export interface Personne {
  id: string;
  nom_complet: string | null;
  email: string | null;
}

export interface SignalementResume {
  id: string;
  ecole_id: string;
  motif: MotifSignalement;
  statut: StatutSignalement;
  question: string;
  commentaire: string | null;
  auteur: Personne;
  nb_sources: number;
  cree_a: string;
  traite_a: string | null;
}

export interface SourceSignalement {
  numero: number;
  passage_id: string;
  document_id: string;
  version_id: string;
  titre_document: string;
  numero_version: number | null;
  page: number | null;
  extrait: string;
  /** Citée dans la réponse (sinon seulement lue par l'IA). */
  citee: boolean;
  etat_actuel: EtatSource;
}

export interface SignalementDetail extends SignalementResume {
  message_id: string;
  conversation_id: string;
  question_complete: string;
  question_recherche: string | null;
  reponse: string | null;
  statut_reponse: string;
  modele: string | null;
  repondu_a: string;
  sources: SourceSignalement[];
  note_traitement: string | null;
  traite_par: Personne | null;
}

export interface SignalementsStatistiques {
  total: number;
  nouveau: number;
  en_cours: number;
  traite: number;
  rejete: number;
}

export interface SignalementsFiltres {
  page: number;
  limit: number;
  statut?: StatutSignalement | '';
  motif?: MotifSignalement | '';
  ecole_id?: string;
  recherche?: string;
}

export const LIBELLES_MOTIF: Record<MotifSignalement, string> = {
  reponse_fausse: 'Réponse fausse',
  source_incorrecte: 'Source incorrecte',
  reponse_incomplete: 'Réponse incomplète',
  document_perime: 'Document périmé',
  inadaptee: 'Contenu inadapté',
  autre: 'Autre',
};

export const LIBELLES_STATUT: Record<StatutSignalement, string> = {
  nouveau: 'Nouveau',
  en_cours: 'En cours',
  traite: 'Traité',
  rejete: 'Rejeté',
};

export const LIBELLES_ETAT_SOURCE: Record<EtatSource, string> = {
  disponible: 'Toujours en ligne',
  supprime: 'Supprimé depuis',
  depublie: 'Dépublié depuis',
  introuvable: 'Introuvable',
};

export function classeStatut(statut: StatutSignalement): string {
  switch (statut) {
    case 'nouveau':
      return 'ui-badge-warning';
    case 'en_cours':
      return 'ui-badge-info';
    case 'traite':
      return 'ui-badge-success';
    default:
      return 'ui-badge-neutral';
  }
}

export function nomPersonne(p: Personne | null | undefined): string {
  if (!p) return '—';
  return p.nom_complet || p.email || 'Compte supprimé';
}
