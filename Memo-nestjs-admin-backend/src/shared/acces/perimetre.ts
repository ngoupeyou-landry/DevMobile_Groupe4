import { ForbiddenException, NotFoundException } from '@nestjs/common';

/**
 * Périmètre de l'appelant : ce que la personne authentifiée peut administrer.
 *
 * Il est calculé une seule fois par requête par le `PermissionGuard`, à partir des
 * affectations (module Affectations), puis attaché à la requête. Tous les modules
 * l'utilisent pour filtrer leurs données par école (README Écoles, section 9.1) :
 * le calcul n'est jamais réécrit module par module.
 */
export interface PerimetreAppelant {
  utilisateurId: string;
  /** École de rattachement du compte. */
  ecoleRattachementId: string;
  /** Titulaire d'une attribution active du rôle système Administrateur plateforme. */
  estAdminPlateforme: boolean;
  /** Écoles pour lesquelles il est Administrateur école (au plus une). */
  ecolesAdministrees: string[];
  /** Union de toutes ses permissions actives, toutes écoles confondues. */
  permissions: string[];
  /** Permissions actives regroupées par école (ecoleId → codes). */
  permissionsParEcole: Record<string, string[]>;
}

/**
 * Jeton d'injection du service qui calcule le périmètre.
 * Défini ici (couche partagée) et implémenté par le module Affectations.
 */
export const RESOLVEUR_PERIMETRE = Symbol('RESOLVEUR_PERIMETRE');

export interface ResolveurPerimetre {
  /** Renvoie `null` si le compte n'existe plus, est supprimé ou n'est pas actif. */
  resoudre(utilisateurId: string): Promise<PerimetreAppelant | null>;
}

/** L'appelant possède-t-il cette permission quelque part ? */
export function aPermission(p: PerimetreAppelant, code: string): boolean {
  return p.permissions.includes(code);
}

/**
 * Écoles dans lesquelles l'appelant possède la permission.
 * `null` signifie « toutes les écoles » (administrateur de plateforme).
 */
export function ecolesPour(p: PerimetreAppelant, code: string): string[] | null {
  if (p.estAdminPlateforme && p.permissions.includes(code)) {
    return null;
  }
  return Object.entries(p.permissionsParEcole)
    .filter(([, codes]) => codes.includes(code))
    .map(([ecoleId]) => ecoleId);
}

/**
 * Écoles dont l'appelant peut consulter le portail (au moins une permission
 * d'administration dans l'école). `null` = toutes les écoles.
 */
export function ecolesVisibles(p: PerimetreAppelant, codesAdministration: readonly string[]): string[] | null {
  if (p.estAdminPlateforme) {
    return null;
  }
  const ecoles = new Set<string>(p.ecolesAdministrees);
  for (const [ecoleId, codes] of Object.entries(p.permissionsParEcole)) {
    if (codes.some((c) => codesAdministration.includes(c))) {
      ecoles.add(ecoleId);
    }
  }
  return [...ecoles];
}

/** L'appelant possède-t-il la permission dans cette école ? */
export function peutDansEcole(p: PerimetreAppelant, code: string, ecoleId: string | null): boolean {
  const ecoles = ecolesPour(p, code);
  if (ecoles === null) return true;
  return ecoleId !== null && ecoles.includes(ecoleId);
}

/**
 * Vérifie l'accès à une ressource d'une école donnée.
 * Une ressource hors périmètre renvoie 404 et non 403, pour ne pas révéler
 * son existence (README Écoles, section 9.1).
 */
export function exigerDansEcole(
  p: PerimetreAppelant,
  code: string,
  ecoleId: string | null,
  messageIntrouvable = 'Ressource introuvable',
): void {
  if (!peutDansEcole(p, code, ecoleId)) {
    throw new NotFoundException(messageIntrouvable);
  }
}

/**
 * Écoles que l'appelant SUPERVISE (signalements, audit) : celles dont il est Administrateur
 * école. `null` = toutes les écoles (Administrateur plateforme).
 * Lève 403 si l'appelant n'administre aucune école : ces écrans sont réservés aux administrateurs.
 */
export function ecolesSupervisees(p: PerimetreAppelant): string[] | null {
  if (p.estAdminPlateforme) return null;
  if (p.ecolesAdministrees.length === 0) {
    throw new ForbiddenException('Réservé aux administrateurs d’école et de plateforme.');
  }
  return [...p.ecolesAdministrees];
}

/** Ressource d'une école hors du périmètre supervisé : 404 (son existence n'est pas révélée). */
export function exigerSupervision(p: PerimetreAppelant, ecoleId: string | null, messageIntrouvable: string): void {
  const ecoles = ecolesSupervisees(p);
  if (ecoles !== null && (!ecoleId || !ecoles.includes(ecoleId))) {
    throw new NotFoundException(messageIntrouvable);
  }
}
