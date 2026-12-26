import { BlocExtrait } from './extraction.service';
import { CHEVAUCHEMENT_PASSAGE, TAILLE_PASSAGE, TAILLE_PASSAGE_MIN } from '../rag.constants';

export type Zone = { x: number; y: number; largeur: number; hauteur: number };

/** Passage issu de la segmentation, avant vectorisation. */
export interface PassageSegmente {
  page: number;
  texte: string;
  zone: Zone | null;
  position: number;
}

/**
 * Étape « segmentation » (README RAG, 4.2 étape 4).
 *
 * - Un passage ne traverse jamais une page : une citation renvoie ainsi à UNE page précise.
 * - Les paragraphes d'une page sont regroupés jusqu'à ~1 000 caractères ; un paragraphe trop
 *   long est coupé aux fins de phrases.
 * - Chaque passage reprend la fin du précédent (~150 caractères), pour ne pas couper une idée.
 * - La zone d'un passage est l'union des zones de ses blocs (quand l'OCR les a fournies).
 */
export function segmenter(blocs: BlocExtrait[]): PassageSegmente[] {
  const parPage = new Map<number, BlocExtrait[]>();
  for (const bloc of blocs) {
    const texte = bloc.texte.trim();
    if (!texte) continue;
    parPage.set(bloc.page, [...(parPage.get(bloc.page) ?? []), { ...bloc, texte }]);
  }

  const passages: PassageSegmente[] = [];
  for (const page of [...parPage.keys()].sort((a, b) => a - b)) {
    // Morceaux de taille raisonnable, chacun avec sa zone
    const morceaux: { texte: string; zone: Zone | null }[] = [];
    for (const bloc of parPage.get(page)!) {
      for (const texte of couperLongTexte(bloc.texte, TAILLE_PASSAGE)) {
        morceaux.push({ texte, zone: bloc.zone });
      }
    }

    let courant: { textes: string[]; zones: (Zone | null)[]; longueur: number } = { textes: [], zones: [], longueur: 0 };
    const fermer = () => {
      if (courant.textes.length === 0) return;
      const texte = courant.textes.join('\n');
      const precedent = passages[passages.length - 1];
      // Un passage trop court est fusionné avec le précédent de la même page
      if (texte.length < TAILLE_PASSAGE_MIN && precedent && precedent.page === page) {
        precedent.texte = `${precedent.texte}\n${texte}`;
        precedent.zone = unir([precedent.zone, ...courant.zones]);
      } else {
        passages.push({ page, texte, zone: unir(courant.zones), position: passages.length });
      }
      courant = { textes: [], zones: [], longueur: 0 };
    };

    for (const morceau of morceaux) {
      if (courant.longueur > 0 && courant.longueur + morceau.texte.length > TAILLE_PASSAGE) {
        const fin = queue(courant.textes.join(' '), CHEVAUCHEMENT_PASSAGE);
        const zoneFin = courant.zones[courant.zones.length - 1] ?? null;
        fermer();
        if (fin) courant = { textes: [fin], zones: [zoneFin], longueur: fin.length };
      }
      courant.textes.push(morceau.texte);
      courant.zones.push(morceau.zone);
      courant.longueur += morceau.texte.length + 1;
    }
    fermer();
  }

  return passages.map((p, i) => ({ ...p, position: i }));
}

/** Coupe un texte trop long aux fins de phrases (ou aux espaces en dernier recours). */
export function couperLongTexte(texte: string, taille: number): string[] {
  if (texte.length <= taille) return [texte];
  const phrases = texte.match(/[^.!?…]+[.!?…]+["»)]*\s*|[^.!?…]+$/g) ?? [texte];
  const resultat: string[] = [];
  let courant = '';
  for (const phrase of phrases) {
    if (phrase.length > taille) {
      if (courant.trim()) resultat.push(courant.trim());
      courant = '';
      for (let i = 0; i < phrase.length; i += taille) {
        resultat.push(phrase.slice(i, i + taille).trim());
      }
      continue;
    }
    if ((courant + phrase).length > taille && courant.trim()) {
      resultat.push(courant.trim());
      courant = '';
    }
    courant += phrase;
  }
  if (courant.trim()) resultat.push(courant.trim());
  return resultat.filter((t) => t.length > 0);
}

/** Les derniers caractères d'un texte, en commençant à un début de mot. */
function queue(texte: string, longueur: number): string {
  if (texte.length <= longueur) return '';
  const fin = texte.slice(texte.length - longueur);
  const espace = fin.indexOf(' ');
  return (espace >= 0 ? fin.slice(espace + 1) : fin).trim();
}

/** Plus petit rectangle qui contient toutes les zones connues. */
function unir(zones: (Zone | null)[]): Zone | null {
  const connues = zones.filter((z): z is Zone => z !== null);
  if (connues.length === 0) return null;
  const x = Math.min(...connues.map((z) => z.x));
  const y = Math.min(...connues.map((z) => z.y));
  const x2 = Math.max(...connues.map((z) => z.x + z.largeur));
  const y2 = Math.max(...connues.map((z) => z.y + z.hauteur));
  return { x, y, largeur: Math.round((x2 - x) * 10_000) / 10_000, hauteur: Math.round((y2 - y) * 10_000) / 10_000 };
}

/**
 * Langue dominante d'un texte (« fr », « en » ou null), par les mots les plus fréquents.
 * Suffisant pour la recherche par mots, qui utilise de toute façon la configuration française.
 */
export function detecterLangue(texte: string): string | null {
  const mots = texte.toLowerCase().split(/[^a-zàâçéèêëîïôûùüÿœ']+/);
  const fr = new Set(['le', 'la', 'les', 'des', 'du', 'et', 'est', 'une', 'pour', 'dans', 'que', 'qui', 'sur', 'au', 'aux', 'avec', 'par', 'pas', 'sont']);
  const en = new Set(['the', 'and', 'of', 'to', 'is', 'in', 'for', 'that', 'with', 'on', 'are', 'this', 'be', 'by', 'from']);
  let scoreFr = 0;
  let scoreEn = 0;
  for (const mot of mots) {
    if (fr.has(mot)) scoreFr++;
    if (en.has(mot)) scoreEn++;
  }
  if (scoreFr + scoreEn < 5) return null;
  return scoreFr >= scoreEn ? 'fr' : 'en';
}
