/**
 * Catalogue des permissions du système.
 *
 * Les codes sont identiques à ceux de la table `roles.permissions` (créée par migration)
 * et au type `Permission` du portail Angular. Ces trois listes doivent rester alignées.
 */
export enum Permission {
  /** Poser des questions au chat sur les documents d'un espace (portée : espace). */
  INTERROGER = 'interroger',
  /** Importer des documents dans un espace (portée : espace). */
  ALIMENTER = 'alimenter',
  /** Consulter l'historique des conversations (portée : espace). */
  CONSULTER_HISTORIQUE = 'consulter_historique',
  /** Créer, modifier, suspendre des comptes et leur attribuer des rôles (portée : école). */
  GERER_UTILISATEURS = 'gerer_utilisateurs',
  /** Créer et modifier les rôles d'une école (portée : école). */
  GERER_ROLES = 'gerer_roles',
  /** Construire et modifier l'arbre des espaces d'une école (portée : école). */
  GERER_ESPACES = 'gerer_espaces',
  /** Créer, modifier et désactiver des écoles (portée : plateforme). */
  GERER_ECOLES = 'gerer_ecoles',
}

/** Portée d'une permission (question 6 du document d'interaction). */
export enum PorteePermission {
  ESPACE = 'espace',
  ECOLE = 'ecole',
  PLATEFORME = 'plateforme',
}

/** Permissions d'administration du portail (portée école ou plateforme). */
export const PERMISSIONS_ADMINISTRATION: readonly string[] = [
  Permission.GERER_UTILISATEURS,
  Permission.GERER_ROLES,
  Permission.GERER_ESPACES,
  Permission.GERER_ECOLES,
];
