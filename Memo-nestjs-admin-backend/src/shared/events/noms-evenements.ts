/**
 * Noms de tous les événements échangés sur le bus interne (EventEmitter2).
 *
 * Toujours utiliser ces constantes plutôt que des chaînes écrites à la main :
 * une faute de frappe dans un nom d'événement ne provoque aucune erreur,
 * l'écouteur ne reçoit simplement jamais rien.
 *
 * Les noms existants sont conservés tels quels (certains en anglais, comme
 * `espace.deleted`) pour ne pas casser les écouteurs déjà en place.
 */
export const EVENEMENTS = {
  // Écoles
  ECOLE_CREEE: 'ecole.creee',
  ECOLE_MODIFIEE: 'ecole.modifiee',
  ECOLE_SUSPENDUE: 'ecole.suspendue',
  ECOLE_DESACTIVEE: 'ecole.desactivee',
  ECOLE_REACTIVEE: 'ecole.reactivee',

  // Espaces documentaires
  ESPACE_CREE: 'espace.cree',
  ESPACE_MODIFIE: 'espace.modifie',
  ESPACE_DEPLACE: 'espace.deplace',
  ESPACE_DESACTIVE: 'espace.desactive',
  ESPACE_REACTIVE: 'espace.reactive',
  ESPACE_SUPPRIME: 'espace.deleted',

  // Documents (le RAG réagit à ces événements ; Documents ne connaît pas le RAG)
  DOCUMENT_DEPOSE: 'document.depose',
  DOCUMENT_VERSION_REMPLACEE: 'document.version_remplacee',
  DOCUMENT_MODIFIE: 'document.modifie',
  DOCUMENT_DEPLACE: 'document.deplace',
  DOCUMENT_PUBLIE: 'document.publie',
  DOCUMENT_DEPUBLIE: 'document.depublie',
  DOCUMENT_SUPPRIME: 'document.supprime',
  DOCUMENT_RETRAITEMENT: 'document.retraitement_demande',

  // Rôles et permissions
  ROLE_CREE: 'role.created',
  ROLE_MODIFIE: 'role.updated',
  ROLE_ARCHIVE: 'role.archived',
  ROLE_RESTAURE: 'role.restored',
  ROLE_SUPPRIME: 'role.deleted',

  // Affectations
  AFFECTATION_MODIFIEE: 'affectation.updated',
  AFFECTATION_REVOQUEE: 'affectation.revoked',
  AFFECTATION_SUSPENDUE: 'affectation.suspendue',
  AFFECTATION_AUDIT: 'affectation.audit',

  // Utilisateurs
  UTILISATEUR_CREE: 'utilisateur.cree',
  UTILISATEUR_MODIFIE: 'utilisateur.modifie',
  UTILISATEUR_SUSPENDU: 'utilisateur.suspendu',
  UTILISATEUR_REACTIVE: 'utilisateur.reactive',
  UTILISATEUR_SUPPRIME: 'utilisateur.supprime',
  UTILISATEUR_RECHERCHE_EMAIL: 'utilisateur.recherche_email',

  // RAG : quota (destinés aux futurs modules Notifications et Audit)
  QUOTA_ALERTE: 'quota.alerte',
  QUESTION_REFUSEE: 'question.refusee',

  // RAG : indexation (émis par le Worker) et preuves
  DOCUMENT_INDEXE: 'document.indexe',
  DOCUMENT_ERREUR_INDEXATION: 'document.erreur_indexation',
  CITATION_REFUSEE: 'citation.refusee',

  // Signalements
  SIGNALEMENT_CREE: 'signalement.cree',
  SIGNALEMENT_TRAITE: 'signalement.traite',
} as const;

/** `document.erreur_indexation` : échec définitif, ou dernière tentative épuisée. */
export interface EvenementErreurIndexation {
  documentId: string;
  versionId: string;
  espaceId: string;
  ecoleId: string;
  titre: string;
  erreur: string;
  definitive: boolean;
}

/** `citation.refusee` : une source citée n'est plus consultable (jamais de texte de document). */
export interface EvenementCitationRefusee {
  utilisateurId: string;
  passageId: string;
  raison: string;
  ecoleId: string | null;
}

/** `signalement.cree` et `signalement.traite` (jamais le texte de la question). */
export interface EvenementSignalement {
  signalementId: string;
  ecoleId: string;
  messageId: string;
  motif: string;
  /** Auteur de l'action : la personne qui signale, ou l'administrateur qui traite. */
  auteurId: string;
  statut: string;
  ancienStatut?: string;
}

/**
 * `quota.alerte` : seuil ou limite atteint. Portée `utilisateur` → prévenir la personne ;
 * portée `ecole` → prévenir l'Administrateur école et l'Administrateur plateforme.
 */
export interface EvenementQuotaAlerte {
  portee: 'utilisateur' | 'ecole';
  niveau: 'seuil' | 'atteint';
  ecoleId: string;
  utilisateurId: string | null;
  periode: string;
  utilisees: number;
  limite: number;
  pourcentage: number;
}

/** `question.refusee` : quota atteint en mode `blocage` (jamais le texte de la question). */
export interface EvenementQuestionRefusee {
  messageId: string | null;
  utilisateurId: string;
  ecoleId: string;
  periode: string;
  motif: 'quota_utilisateur' | 'quota_ecole';
}

/**
 * Données communes aux événements `utilisateur.*`.
 * `utilisateurId` est lu par Auth, `id` et `ecole_id` par le module Écoles.
 */
export interface EvenementUtilisateur {
  id: string;
  utilisateurId: string;
  ecole_id: string;
  auteurId?: string | null;
}

/** Données des événements `affectation.*` (invalidation de cache côté RAG, audit). */
export interface EvenementAffectation {
  utilisateurId: string;
  attributionId?: string;
  roleId?: string | null;
  espaceIds?: string[];
  action: string;
  auteurId?: string | null;
  /** École de l'attribution, quand elle est connue (filtrage de l'audit). */
  ecoleId?: string | null;
}

/** Données des événements `role.*`. */
export interface EvenementRole {
  roleId: string;
  ecoleId: string | null;
  auteurId?: string | null;
}

/**
 * Données des événements `document.*`. Lues par Espaces (projection `documents_ref`),
 * puis par le RAG (passages actifs) et l'Audit.
 */
export interface EvenementDocument {
  documentId: string;
  /** Version concernée (dépôt, nouvelle version, retraitement). */
  versionId?: string | null;
  espaceId: string;
  /** Espace d'origine, pour `document.deplace`. */
  ancienEspaceId?: string | null;
  ecoleId: string;
  titre: string;
  tailleOctets?: number;
  auteurId?: string | null;
}
