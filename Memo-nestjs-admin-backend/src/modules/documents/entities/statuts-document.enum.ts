/**
 * Statuts du module Documents, dans un fichier séparé des entités pour éviter tout import
 * circulaire au chargement (Document ↔ DocumentVersion).
 */

/** Publication : un passage n'est récupérable que si le document est publié (EF-ET-10). */
export enum StatutPublication {
  BROUILLON = 'brouillon',
  PUBLIE = 'publie',
  ARCHIVE = 'archive',
}

/** Traitement d'une version par le pipeline d'indexation du RAG. */
export enum StatutTraitement {
  EN_ATTENTE = 'en_attente',
  EN_COURS = 'en_cours',
  DISPONIBLE = 'disponible',
  /** Échec, nouvel essai planifié (`disponible_a`). */
  ERREUR = 'erreur',
  /** Plus de nouvel essai ; « Réessayer » reste possible. */
  ERREUR_DEFINITIVE = 'erreur_definitive',
  /** Remplacée par une version plus récente avant d'avoir été traitée. */
  ANNULEE = 'annulee',
}

/** Étape du traitement en cours (pour afficher les 6 états demandés par EF-ET-03). */
export enum EtapeTraitement {
  OCR = 'ocr',
  SEGMENTATION = 'segmentation',
  INDEXATION = 'indexation',
}

/** Les six états visibles par l'utilisateur. */
export type EtatAffiche = 'en_attente' | 'ocr' | 'segmentation' | 'indexation' | 'disponible' | 'erreur';

export function etatAffiche(statut: StatutTraitement, etape: EtapeTraitement | null): EtatAffiche {
  switch (statut) {
    case StatutTraitement.EN_ATTENTE:
    case StatutTraitement.ANNULEE:
      return 'en_attente';
    case StatutTraitement.EN_COURS:
      return etape ?? 'ocr';
    case StatutTraitement.DISPONIBLE:
      return 'disponible';
    default:
      return 'erreur';
  }
}
