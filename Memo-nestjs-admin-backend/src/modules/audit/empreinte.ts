import { createHash } from 'node:crypto';

/** Contenu d'une entrée couvert par l'empreinte. */
export interface ContenuEmpreinte {
  cree_a: Date;
  action: string;
  categorie: string;
  resultat: string;
  auteur_id: string | null;
  ecole_id: string | null;
  cible_type: string | null;
  cible_id: string | null;
  details: Record<string, unknown>;
}

/**
 * JSON canonique : clés triées à tous les niveaux. Indispensable car `jsonb` réordonne les clés :
 * sans cela, une entrée relue n'aurait plus la même empreinte.
 */
export function jsonStable(valeur: unknown): string {
  if (valeur === null || typeof valeur !== 'object') return JSON.stringify(valeur) ?? 'null';
  if (Array.isArray(valeur)) return `[${valeur.map((v) => jsonStable(v)).join(',')}]`;
  const objet = valeur as Record<string, unknown>;
  const cles = Object.keys(objet)
    .filter((k) => objet[k] !== undefined)
    .sort();
  return `{${cles.map((k) => `${JSON.stringify(k)}:${jsonStable(objet[k])}`).join(',')}}`;
}

/** Détails tels qu'ils seront relus de la base (dates en texte, `undefined` retirés). */
export function normaliserDetails(details: Record<string, unknown> | undefined): Record<string, unknown> {
  return JSON.parse(JSON.stringify(details ?? {})) as Record<string, unknown>;
}

/** Empreinte SHA-256 d'une entrée, chaînée à celle de l'entrée précédente. */
export function calculerEmpreinte(contenu: ContenuEmpreinte, empreintePrecedente: string | null): string {
  const canonique = jsonStable({
    cree_a: contenu.cree_a.toISOString(),
    action: contenu.action,
    categorie: contenu.categorie,
    resultat: contenu.resultat,
    auteur_id: contenu.auteur_id,
    ecole_id: contenu.ecole_id,
    cible_type: contenu.cible_type,
    cible_id: contenu.cible_id,
    details: contenu.details,
  });
  return createHash('sha256')
    .update(`${empreintePrecedente ?? ''}|${canonique}`)
    .digest('hex');
}
