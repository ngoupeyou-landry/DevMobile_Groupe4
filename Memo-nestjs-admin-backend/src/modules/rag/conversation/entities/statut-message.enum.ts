/** États d'un message (README RAG, 10.2). Fichier séparé des entités : aucun import circulaire. */
export enum StatutMessage {
  /** Génération en cours, flux ouvert. */
  EN_COURS = 'en_cours',
  /** Réponse complète, citations validées. */
  TERMINE = 'termine',
  /** Flux coupé (réseau, utilisateur parti) ; le texte reçu est conservé, signalé incomplet. */
  INTERROMPU = 'interrompu',
  /** Incertitude servie : aucun espace, rien de pertinent, ou aucune citation valide. */
  SANS_PREUVE = 'sans_preuve',
  /** Refusé par le quota (étape 7). */
  REFUSE_QUOTA = 'refuse_quota',
  /** Échec du modèle ou du serveur. */
  ERREUR = 'erreur',
}

/** Passage transmis au modèle, conservé tel quel avec le message. */
export interface PassageConserve {
  numero: number;
  passage_id: string;
  document_id: string;
  version_id: string;
  espace_id: string;
  titre_document: string;
  numero_version: number | null;
  page: number | null;
  zone: { x: number; y: number; largeur: number; hauteur: number } | null;
  extrait: string;
  trouve_par: string;
}

/** Citation affichée : un passage réellement cité dans la réponse validée. */
export type CitationConservee = PassageConserve;
