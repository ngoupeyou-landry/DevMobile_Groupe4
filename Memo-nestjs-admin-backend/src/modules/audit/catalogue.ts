/**
 * Libellés lisibles des actions tracées, affichés dans le portail. Une action inconnue
 * garde son nom technique.
 */
export const LIBELLES_ACTIONS: Record<string, string> = {
  // Écoles
  'ecole.creee': 'École créée',
  'ecole.modifiee': 'École modifiée',
  'ecole.suspendue': 'École suspendue',
  'ecole.desactivee': 'École désactivée',
  'ecole.reactivee': 'École réactivée',

  // Utilisateurs
  'utilisateur.cree': 'Compte créé',
  'utilisateur.modifie': 'Compte modifié',
  'utilisateur.suspendu': 'Compte suspendu',
  'utilisateur.reactive': 'Compte réactivé',
  'utilisateur.supprime': 'Compte supprimé',
  'utilisateur.recherche_email': 'Recherche d’un compte par e-mail',

  // Rôles
  'role.created': 'Rôle créé',
  'role.updated': 'Rôle modifié',
  'role.archived': 'Rôle archivé',
  'role.restored': 'Rôle restauré',
  'role.deleted': 'Rôle supprimé',

  // Affectations
  'affectation.attribution_creee': 'Rôle attribué',
  'affectation.attribution_revoquee': 'Rôle retiré',
  'affectation.recalcul_role': 'Affectations recalculées (rôle modifié)',
  'affectation.espace_supprime': 'Affectations révoquées (espace supprimé)',
  'affectation.compte_suspendu': 'Affectations suspendues (compte suspendu)',
  'affectation.compte_reactive': 'Affectations réactivées (compte réactivé)',
  'affectation.compte_supprime': 'Affectations révoquées (compte supprimé)',

  // Espaces
  'espace.cree': 'Espace créé',
  'espace.modifie': 'Espace modifié',
  'espace.deplace': 'Espace déplacé',
  'espace.desactive': 'Espace désactivé',
  'espace.reactive': 'Espace réactivé',
  'espace.deleted': 'Espace supprimé',

  // Documents
  'document.depose': 'Document déposé',
  'document.version_remplacee': 'Nouvelle version déposée',
  'document.modifie': 'Document modifié',
  'document.deplace': 'Document déplacé',
  'document.publie': 'Document publié',
  'document.depublie': 'Document dépublié',
  'document.supprime': 'Document supprimé',
  'document.retraitement_demande': 'Nouveau traitement demandé',

  // Indexation (Worker)
  'document.indexe': 'Document indexé',
  'document.erreur_indexation': 'Échec de l’indexation',

  // Quota et accès
  'question.refusee': 'Question refusée (quota atteint)',
  'quota.alerte': 'Alerte de quota',
  'citation.refusee': 'Accès refusé à une source citée',

  // Signalements
  'signalement.cree': 'Réponse signalée',
  'signalement.traite': 'Signalement traité',
};

export function libelleAction(action: string): string {
  return LIBELLES_ACTIONS[action] ?? action;
}
