/** Modèles du journal d'audit (lecture seule). */

export type CategorieAudit =
  | 'ecoles'
  | 'utilisateurs'
  | 'roles'
  | 'affectations'
  | 'espaces'
  | 'documents'
  | 'indexation'
  | 'quota'
  | 'acces'
  | 'signalements';

export type ResultatAudit = 'succes' | 'refus' | 'echec';

export interface EntreeAudit {
  id: string;
  cree_a: string;
  action: string;
  libelle: string;
  categorie: CategorieAudit;
  resultat: ResultatAudit;
  /** null : action du système (Worker, recalcul automatique). */
  auteur: { id: string; nom_complet: string | null; email: string | null } | null;
  ecole_id: string | null;
  cible_type: string | null;
  cible_id: string | null;
  details: Record<string, unknown>;
}

export interface AuditFiltres {
  page: number;
  limit: number;
  categorie?: CategorieAudit | '';
  resultat?: ResultatAudit | '';
  ecole_id?: string;
  recherche?: string;
  date_min?: string;
  date_max?: string;
}

export interface VerificationAudit {
  valide: boolean;
  nb_entrees: number;
  premiere_rupture: string | null;
  verifie_a: string;
}

export const LIBELLES_CATEGORIE: Record<CategorieAudit, string> = {
  ecoles: 'Écoles',
  utilisateurs: 'Utilisateurs',
  roles: 'Rôles',
  affectations: 'Affectations',
  espaces: 'Espaces',
  documents: 'Documents',
  indexation: 'Indexation',
  quota: 'Quota',
  acces: 'Accès',
  signalements: 'Signalements',
};

export const LIBELLES_RESULTAT: Record<ResultatAudit, string> = {
  succes: 'Succès',
  refus: 'Refusé',
  echec: 'Échec',
};

export function classeResultat(resultat: ResultatAudit): string {
  return resultat === 'succes' ? 'ui-badge-success' : resultat === 'refus' ? 'ui-badge-warning' : 'ui-badge-danger';
}

/** Détails affichables : on retire les valeurs vides. */
export function detailsAffichables(details: Record<string, unknown>): { cle: string; valeur: string }[] {
  return Object.entries(details ?? {})
    .filter(([, v]) => v !== null && v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0))
    .map(([cle, v]) => ({
      cle: cle.replace(/_/g, ' '),
      valeur: typeof v === 'object' ? JSON.stringify(v, null, 1) : String(v),
    }));
}
