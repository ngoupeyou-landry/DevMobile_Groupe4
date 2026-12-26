/**
 * Modèle de langage qui rédige les réponses (README RAG, 6.2 étape 10).
 *
 * Le reste du RAG ne connaît que cette interface : changer de fournisseur (Gemini Flash, Groq…)
 * ne touche qu'une implémentation et une variable du .env.
 */
export interface RequeteLlm {
  /** Consigne système (règles de réponse). */
  systeme: string;
  /** Contenu envoyé : passages, historique éventuel, question. */
  contenu: string;
  temperature: number;
  maxJetonsSortie: number;
  /**
   * Schéma JSON attendu (facultatif) : le modèle répond alors UNIQUEMENT en JSON conforme
   * (utilisé par le reranker).
   */
  schemaJson?: Record<string, unknown>;
}

export interface ResultatLlm {
  texte: string;
  jetonsEntree: number | null;
  jetonsSortie: number | null;
  /** Raison de fin donnée par le modèle (STOP, MAX_TOKENS, SAFETY…). */
  raisonFin: string | null;
}

export interface LlmClient {
  readonly modele: string;
  /** Réponse complète en un seul appel (reformulation, tests). */
  generer(requete: RequeteLlm, signal?: AbortSignal): Promise<ResultatLlm>;
  /** Réponse en flux : `surJeton` reçoit chaque morceau de texte dès qu'il arrive. */
  genererFlux(requete: RequeteLlm, surJeton: (texte: string) => void, signal?: AbortSignal): Promise<ResultatLlm>;
}

export const LLM_CLIENT = Symbol('LLM_CLIENT');

/** Erreur du modèle de langage. Il n'y a PAS de repli silencieux : l'utilisateur est prévenu. */
export class ErreurLlm extends Error {
  constructor(
    message: string,
    public readonly temporaire: boolean,
  ) {
    super(message);
  }
}
