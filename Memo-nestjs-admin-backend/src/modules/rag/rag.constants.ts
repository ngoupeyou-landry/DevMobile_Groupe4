/**
 * Constantes du module RAG.
 *
 * ⚠️ DIMENSION_EMBEDDING fixe le schéma de la table `rag.passages` (migration 0009).
 * En changer oblige à recréer la colonne et à revectoriser TOUS les documents.
 */
export const DIMENSION_EMBEDDING = 768;

/** Taille visée d'un passage, en caractères (environ un paragraphe). */
export const TAILLE_PASSAGE = 1000;
/** Chevauchement entre deux passages consécutifs, pour ne pas couper une idée en deux. */
export const CHEVAUCHEMENT_PASSAGE = 150;
/** En dessous, un passage est trop court pour être utile et il est fusionné avec le précédent. */
export const TAILLE_PASSAGE_MIN = 40;

/** Une page de PDF avec moins de caractères est considérée comme scannée : elle passe à l'OCR. */
export const SEUIL_TEXTE_PAGE = 30;
/** Résolution du rendu d'une page scannée avant OCR (2 = deux fois la taille d'origine). */
export const ECHELLE_RENDU_OCR = 2;

/** Nombre de textes envoyés par appel au service d'embeddings (limite de l'API Gemini : 100). */
export const TAILLE_LOT_EMBEDDINGS = 100;
