import { Permission } from '@core/models/permission';

export type StatutAffectation = 'active' | 'suspendue' | 'revoquee' | 'invalidee';

/** Un droit réel : une permission sur un espace. */
export interface AffectationLigne {
  id: string;
  espace_id: string | null;
  espace_nom: string | null;
  permission_code: Permission;
  statut: StatutAffectation;
}

/** Un rôle attribué à une personne, avec les affectations qu'il a produites. */
export interface Attribution {
  id: string;
  utilisateur_id: string;
  role_id: string | null;
  role_nom: string;
  role_code_systeme: string | null;
  ecole_id: string | null;
  ecole_nom: string | null;
  espace_variable: { id: string; nom: string } | null;
  permissions_exclues: Permission[];
  statut: StatutAffectation;
  affectations: AffectationLigne[];
  cree_a: string;
}

export interface CreationAttributionForm {
  utilisateur_id: string;
  role_id: string;
  espace_variable_id?: string | null;
  permissions_exclues?: Permission[];
}

/** Personne sélectionnable dans la page (liste ou recherche par email exact). */
export interface PersonneResume {
  id: string;
  email: string;
  nom: string;
  prenom: string | null;
  ecole?: { id: string; nom: string };
  statut?: string;
}

export interface EspaceAccessible {
  id: string;
  nom: string;
  ecole_id: string;
  ecole_nom: string | null;
  parent_id: string | null;
  role_systeme: string | null;
  origine: 'directe' | 'heritee';
}
