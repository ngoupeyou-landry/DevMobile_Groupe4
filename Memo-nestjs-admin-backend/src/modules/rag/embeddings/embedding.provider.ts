/**
 * Service d'embeddings : transforme un texte en vecteur qui représente son sens.
 *
 * Le reste du RAG ne connaît que cette interface (README RAG, question 5) : changer de fournisseur
 * ne touche qu'une implémentation. Le choix du modèle fixe la dimension des vecteurs, donc le schéma.
 */
export interface EmbeddingProvider {
  /** Nom du modèle, enregistré pour savoir comment les passages ont été vectorisés. */
  readonly modele: string;

  /**
   * Vecteurs de passages à indexer (tâche « RETRIEVAL_DOCUMENT »).
   * `titre` : le titre du document, qui améliore la qualité de la recherche.
   */
  vectoriserPassages(textes: string[], titre?: string): Promise<number[][]>;

  /** Vecteur d'une question (tâche « RETRIEVAL_QUERY »). */
  vectoriserQuestion(texte: string): Promise<number[]>;
}

export const EMBEDDING_PROVIDER = Symbol('EMBEDDING_PROVIDER');

/** Erreur du service d'embeddings ; `temporaire` indique qu'un nouvel essai a du sens. */
export class ErreurEmbeddings extends Error {
  constructor(
    message: string,
    public readonly temporaire: boolean,
  ) {
    super(message);
  }
}

/** Ramène un vecteur à une longueur de 1 (utile pour une dimension réduite). */
export function normaliser(vecteur: number[]): number[] {
  const norme = Math.sqrt(vecteur.reduce((s, v) => s + v * v, 0));
  return norme > 0 ? vecteur.map((v) => v / norme) : vecteur;
}
