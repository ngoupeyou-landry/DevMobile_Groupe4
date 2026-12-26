import { Permission } from './permission';

/** École proposée dans les filtres et formulaires (`GET /ecoles/options`). */
export interface EcoleOption {
  id: string;
  nom: string;
  statut: 'active' | 'suspendue' | 'desactivee';
  domaine_google: string | null;
}

/** Espace proposé dans les formulaires de rôle et d'attribution. */
export interface EspaceOption {
  id: string;
  nom: string;
  ecole_id: string;
  parent_id: string | null;
  statut: 'actif' | 'inactif';
  role_systeme: string | null;
}

export type PorteePermission = 'espace' | 'ecole' | 'plateforme';

/** Entrée du catalogue des permissions (`GET /roles/permissions`). */
export interface PermissionCatalogue {
  code: Permission;
  libelle: string;
  description: string | null;
  portee: PorteePermission;
  ordre: number;
}

export type ModeEspace = 'fixe' | 'variable' | 'systeme_ecole' | 'aucun';
export type CodeSystemeRole = 'admin_plateforme' | 'admin_ecole' | 'parent_invite';

export interface EntreeRole {
  id: string;
  mode_espace: ModeEspace;
  espace_id: string | null;
  espace_nom: string | null;
  espace_statut: string | null;
  statut: 'valide' | 'invalide';
  permissions: Permission[];
}

/** Rôle tel que renvoyé par l'API (`/roles`, `/roles/assignables`). */
export interface Role {
  id: string;
  ecole_id: string | null;
  code_systeme: CodeSystemeRole | null;
  systeme: boolean;
  modifiable: boolean;
  nom: string;
  description: string | null;
  statut: 'actif' | 'archive';
  entrees: EntreeRole[];
  a_espace_variable: boolean;
  nb_attributions: number;
  cree_a: string;
  mis_a_jour_a: string;
}

/** Libellé lisible de l'endroit où s'applique une entrée de rôle. */
export function libelleEntree(entree: EntreeRole): string {
  switch (entree.mode_espace) {
    case 'fixe':
      return entree.espace_nom ?? 'Espace supprimé';
    case 'variable':
      return 'Espace choisi à l’attribution';
    case 'systeme_ecole':
      return 'Toute l’école de rattachement';
    case 'aucun':
      return 'Toute la plateforme';
  }
}
