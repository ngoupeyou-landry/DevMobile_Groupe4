export type StatutPublication = 'brouillon' | 'publie' | 'archive';

/** Les six états de traitement visibles par l'utilisateur (EF-ET-03). */
export type EtatTraitement = 'en_attente' | 'ocr' | 'segmentation' | 'indexation' | 'disponible' | 'erreur';

export interface VersionDocument {
  id: string;
  numero: number;
  nom_fichier: string;
  type_mime: string;
  taille_octets: number;
  empreinte_sha256: string;
  commentaire: string | null;
  statut_traitement: string;
  etape: string | null;
  etat: EtatTraitement;
  tentatives: number;
  derniere_erreur: string | null;
  /** Version dont les passages sont interrogeables. */
  active: boolean;
  cree_a: string;
  traite_a: string | null;
}

export interface DocumentItem {
  id: string;
  titre: string;
  description: string | null;
  auteur: string | null;
  date_document: string | null;
  tags: string[];
  espace: { id: string; nom: string };
  ecole: { id: string; nom: string };
  statut_publication: StatutPublication;
  version_courante: VersionDocument | null;
  version_active_numero: number | null;
  nb_versions: number;
  peut_modifier: boolean;
  versions?: VersionDocument[];
  cree_a: string;
  mis_a_jour_a: string;
}

export interface DocumentsStatistiques {
  total: number;
  disponibles: number;
  en_traitement: number;
  en_erreur: number;
  taille_totale_octets: number;
}

export interface DocumentsFiltres {
  page: number;
  limit: number;
  recherche?: string;
  ecole_id?: string;
  espace_id?: string;
  etat?: 'en_attente' | 'en_traitement' | 'disponible' | 'erreur' | '';
  statut_publication?: StatutPublication | '';
}

export interface MetadonneesDocument {
  titre?: string;
  description?: string;
  auteur?: string;
  date_document?: string;
  tags?: string[];
}

export interface DepotDocument extends MetadonneesDocument {
  espace_id: string;
  statut_publication?: StatutPublication;
}

export const LIBELLES_ETAT: Record<EtatTraitement, string> = {
  en_attente: 'En attente',
  ocr: 'OCR',
  segmentation: 'Segmentation',
  indexation: 'Indexation',
  disponible: 'Disponible',
  erreur: 'Erreur',
};

export const LIBELLES_PUBLICATION: Record<StatutPublication, string> = {
  brouillon: 'Brouillon',
  publie: 'Publié',
  archive: 'Archivé',
};

export function classeEtat(etat: EtatTraitement): string {
  if (etat === 'disponible') return 'ui-badge-success';
  if (etat === 'erreur') return 'ui-badge-danger';
  return 'ui-badge-info';
}

/** Le traitement est-il encore en cours (pour rafraîchir automatiquement) ? */
export function estEnTraitement(etat: EtatTraitement | undefined): boolean {
  return etat === 'en_attente' || etat === 'ocr' || etat === 'segmentation' || etat === 'indexation';
}

export function formaterTaille(octets: number): string {
  if (octets < 1024) return `${octets} o`;
  if (octets < 1024 * 1024) return `${(octets / 1024).toFixed(0)} Ko`;
  if (octets < 1024 * 1024 * 1024) return `${(octets / 1024 / 1024).toFixed(1)} Mo`;
  return `${(octets / 1024 / 1024 / 1024).toFixed(2)} Go`;
}

/** Formats acceptés (cahier des charges 4.1) et taille maximale, alignés sur le backend. */
export const FORMATS_ACCEPTES = '.pdf,.jpg,.jpeg,.png,.heic,.heif,application/pdf,image/jpeg,image/png,image/heic';
export const TAILLE_MAX_OCTETS = 50 * 1024 * 1024;
