import { Permission } from '@core/models/permission';
export type { Role, EntreeRole, ModeEspace, PermissionCatalogue } from '@core/models/referentiels';

export type StatutRole = 'actif' | 'archive';

export interface RolesFiltres {
  page: number;
  limit: number;
  recherche?: string;
  ecole_id?: string;
  statut?: StatutRole | '';
}

/** Entrée saisie dans le formulaire : espace fixe ou variable, et ses permissions. */
export interface EntreeRoleForm {
  mode_espace: 'fixe' | 'variable';
  espace_id?: string | null;
  permissions: Permission[];
}

export interface CreationRoleForm {
  ecole_id: string;
  nom: string;
  description?: string | null;
  entrees: EntreeRoleForm[];
}

export type ModificationRoleForm = Omit<CreationRoleForm, 'ecole_id'>;
