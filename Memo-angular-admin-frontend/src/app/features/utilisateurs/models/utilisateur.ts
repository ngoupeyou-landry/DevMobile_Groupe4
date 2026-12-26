import { Permission } from '@core/models/permission';

export type StatutUtilisateur = 'invite' | 'actif' | 'suspendu';

export interface RoleResume {
  attribution_id: string;
  nom: string;
  code_systeme: string | null;
  statut: string;
}

export interface Utilisateur {
  id: string;
  email: string;
  nom: string;
  prenom: string | null;
  ecole: { id: string; nom: string };
  statut: StatutUtilisateur;
  hors_domaine: boolean;
  connexion_par_mot_de_passe: boolean;
  roles: RoleResume[];
  derniere_connexion_a: string | null;
  cree_a: string;
  mis_a_jour_a: string;
}

export interface UtilisateursStatistiques {
  total: number;
  actifs: number;
  invites: number;
  suspendus: number;
  hors_domaine: number;
}

export interface UtilisateursFiltres {
  page: number;
  limit: number;
  recherche?: string;
  ecole_id?: string;
  statut?: StatutUtilisateur | '';
}

export interface CreationUtilisateurForm {
  email: string;
  nom: string;
  prenom?: string | null;
  ecole_id: string;
  role_id: string;
  espace_variable_id?: string | null;
  permissions_exclues?: Permission[];
  confirmer_hors_domaine?: boolean;
  mot_de_passe?: string;
}

export interface ModificationUtilisateurForm {
  nom?: string;
  prenom?: string | null;
}

/** Espace qu'une personne peut interroger, avec l'origine de l'accès. */
export interface EspaceAccessible {
  id: string;
  nom: string;
  ecole_id: string;
  ecole_nom: string | null;
  parent_id: string | null;
  role_systeme: string | null;
  origine: 'directe' | 'heritee';
}

export function libelleStatutUtilisateur(statut: StatutUtilisateur): string {
  switch (statut) {
    case 'actif':
      return 'Actif';
    case 'invite':
      return 'Invité';
    case 'suspendu':
      return 'Suspendu';
  }
}

export function classeStatutUtilisateur(statut: StatutUtilisateur): string {
  switch (statut) {
    case 'actif':
      return 'ui-badge-success';
    case 'invite':
      return 'ui-badge-info';
    case 'suspendu':
      return 'ui-badge-danger';
  }
}
