import { Permission } from './permission';

/** Profil renvoyé par `GET /auth/me` : les permissions viennent des affectations. */
export interface UtilisateurSession {
  id: string;
  email: string;
  nom: string;
  prenom?: string | null;
  ecoleId?: string | null;
  statut?: string;
  /** Union de toutes les permissions actives, toutes écoles confondues. */
  permissions: Permission[];
  estAdminPlateforme?: boolean;
  ecolesAdministrees?: string[];
  /** Permissions par école (ecoleId → codes). */
  permissionsParEcole?: Record<string, Permission[]>;
}
