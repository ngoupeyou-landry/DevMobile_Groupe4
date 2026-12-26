/**
 * Erreur qui ne disparaîtra pas en réessayant (fichier illisible, format non pris en charge,
 * aucun texte) : la version passe directement en « erreur définitive » (README RAG, 4.5).
 * Toute autre erreur est considérée comme temporaire et donne lieu à un nouvel essai.
 */
export class ErreurDefinitive extends Error {}
