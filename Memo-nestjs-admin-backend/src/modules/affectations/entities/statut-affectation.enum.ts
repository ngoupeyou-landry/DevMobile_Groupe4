/**
 * Statut commun aux attributions et aux affectations :
 * - active    : le droit s'applique ;
 * - suspendue : compte suspendu ; rétablie exactement à la réactivation ;
 * - revoquee  : retrait volontaire ; jamais rétablie ;
 * - invalidee : le recalcul n'a pas pu la produire (espace introuvable…).
 *
 * Défini dans un fichier séparé pour éviter un import circulaire entre les deux entités
 * (Attribution ↔ Affectation), qui laisserait l'énumération indéfinie au chargement.
 */
export enum StatutAffectation {
  ACTIVE = 'active',
  SUSPENDUE = 'suspendue',
  REVOQUEE = 'revoquee',
  INVALIDEE = 'invalidee',
}
