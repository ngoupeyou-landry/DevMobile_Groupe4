import { REPONSE_PREUVE_INSUFFISANTE, SENTINELLE_PREUVE_INSUFFISANTE } from './prompt';

export interface ResultatValidation {
  /** Réponse finale, nettoyée des citations invalides. */
  texte: string;
  /** Numéros de passages réellement cités, dans l'ordre de première apparition. */
  numerosCites: number[];
  /** Nombre de marqueurs retirés parce qu'ils ne renvoyaient à aucun passage transmis. */
  marqueursRetires: number;
  /** Vrai si la réponse a été remplacée par la formulation d'incertitude. */
  sansPreuve: boolean;
}

const MARQUEUR = /\[\s*(\d+(?:\s*[,;]\s*\d+)*)\s*\]/g;

/**
 * « On ne croit pas le modèle sur parole » (README RAG, 5.5) : chaque marqueur [n] doit renvoyer
 * à un passage réellement transmis (1 à `nbPassages`).
 * - un marqueur qui ne renvoie à rien est RETIRÉ ;
 * - s'il ne reste aucune citation valide, la réponse est REMPLACÉE par l'incertitude ;
 * - la réponse « PREUVE_INSUFFISANTE » du modèle donne aussi l'incertitude.
 * Ainsi, une référence inventée ne parvient jamais à l'utilisateur.
 */
export function validerCitations(reponse: string, nbPassages: number): ResultatValidation {
  const brut = reponse.trim();
  if (brut.length === 0 || brut.includes(SENTINELLE_PREUVE_INSUFFISANTE)) {
    return { texte: REPONSE_PREUVE_INSUFFISANTE, numerosCites: [], marqueursRetires: 0, sansPreuve: true };
  }

  const cites: number[] = [];
  let retires = 0;
  const texte = brut
    .replace(MARQUEUR, (_tout, liste: string) => {
      const valides: number[] = [];
      for (const morceau of liste.split(/[,;]/)) {
        const n = Number(morceau.trim());
        if (Number.isInteger(n) && n >= 1 && n <= nbPassages) {
          if (!valides.includes(n)) valides.push(n);
          if (!cites.includes(n)) cites.push(n);
        } else {
          retires++;
        }
      }
      return valides.map((n) => `[${n}]`).join('');
    })
    .replace(/[ \t]+([.,;:!?])/g, '$1')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();

  if (cites.length === 0) {
    return { texte: REPONSE_PREUVE_INSUFFISANTE, numerosCites: [], marqueursRetires: retires, sansPreuve: true };
  }
  return { texte, numerosCites: cites, marqueursRetires: retires, sansPreuve: false };
}
