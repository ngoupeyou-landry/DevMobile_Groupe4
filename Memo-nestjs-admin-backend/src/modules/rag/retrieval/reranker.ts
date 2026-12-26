import { Logger } from '@nestjs/common';

/** Passage soumis au reranker. */
export interface CandidatReranker {
  id: string;
  texte: string;
}

/**
 * Reranker : relit la question et les candidats, et renvoie leurs identifiants du plus au moins
 * pertinent (README RAG, 5.5). Il ne touche jamais aux droits : tous les candidats sont déjà
 * autorisés, le filtre ayant été appliqué dans la recherche.
 */
export interface Reranker {
  readonly nom: string;
  reclasser(question: string, candidats: CandidatReranker[]): Promise<string[]>;
}

export const RERANKER = Symbol('RERANKER');

/** Reranker par défaut : garde l'ordre de la fusion RRF, sans aucun appel ni token consommé. */
export class RerankerAucun implements Reranker {
  readonly nom = 'aucun';

  async reclasser(_question: string, candidats: CandidatReranker[]): Promise<string[]> {
    return candidats.map((c) => c.id);
  }
}

/** Ce qui a réellement servi au classement, enregistré avec chaque réponse. */
export type ModeReranker = string; // 'aucun' | 'gemini' | 'echec' | 'coupe'

export interface ResultatReclassement {
  ordre: string[];
  mode: ModeReranker;
}

const ECHECS_AVANT_COUPURE = 3;
const DUREE_COUPURE_MS = 5 * 60_000;

/**
 * Protège n'importe quel reranker (question ouverte 4 du README RAG) :
 * - délai maximal : au-delà, l'ordre RRF est gardé ;
 * - toute erreur (panne, quota épuisé, clé invalide) est interceptée : la question n'échoue jamais ;
 * - le résultat est vérifié : seuls les identifiants réellement envoyés sont gardés, sans doublon ;
 *   les candidats oubliés sont remis à la suite, dans l'ordre RRF ;
 * - coupe-circuit : après 3 échecs de suite, le reranker n'est plus appelé pendant 5 minutes.
 */
export class RerankerProtege {
  private readonly logger = new Logger(RerankerProtege.name);
  private echecsConsecutifs = 0;
  private coupeJusqua = 0;

  constructor(
    private readonly reranker: Reranker,
    private readonly delaiMaxMs: number,
    private readonly maintenant: () => number = Date.now,
  ) {}

  get nom(): string {
    return this.reranker.nom;
  }

  async reclasser(question: string, candidats: CandidatReranker[]): Promise<ResultatReclassement> {
    const ordreRrf = candidats.map((c) => c.id);
    if (this.reranker instanceof RerankerAucun || candidats.length <= 1) {
      return { ordre: ordreRrf, mode: this.reranker.nom };
    }
    if (this.maintenant() < this.coupeJusqua) {
      return { ordre: ordreRrf, mode: 'coupe' };
    }

    try {
      const ordre = await this.avecDelai(this.reranker.reclasser(question, candidats));
      const valide = this.valider(ordre, ordreRrf);
      if (valide.length === 0) throw new Error('classement inutilisable');
      this.echecsConsecutifs = 0;
      return { ordre: valide, mode: this.reranker.nom };
    } catch (err: any) {
      this.echecsConsecutifs++;
      if (this.echecsConsecutifs >= ECHECS_AVANT_COUPURE) {
        this.coupeJusqua = this.maintenant() + DUREE_COUPURE_MS;
        this.echecsConsecutifs = 0;
        this.logger.warn(`Reranker coupé ${DUREE_COUPURE_MS / 60_000} min après ${ECHECS_AVANT_COUPURE} échecs`);
      }
      // Jamais le texte de la question dans les journaux
      this.logger.warn(`Reranker indisponible, ordre RRF utilisé : ${err?.message ?? 'erreur inconnue'}`);
      return { ordre: ordreRrf, mode: 'echec' };
    }
  }

  /** Garde les identifiants connus, sans doublon, puis ajoute les oubliés dans l'ordre RRF. */
  private valider(ordre: unknown, ordreRrf: string[]): string[] {
    if (!Array.isArray(ordre)) return [];
    const connus = new Set(ordreRrf);
    const vus = new Set<string>();
    const resultat: string[] = [];
    for (const id of ordre) {
      if (typeof id === 'string' && connus.has(id) && !vus.has(id)) {
        vus.add(id);
        resultat.push(id);
      }
    }
    if (resultat.length === 0) return [];
    return [...resultat, ...ordreRrf.filter((id) => !vus.has(id))];
  }

  private avecDelai<T>(promesse: Promise<T>): Promise<T> {
    let minuterie: ReturnType<typeof setTimeout>;
    const delai = new Promise<never>((_, rejeter) => {
      minuterie = setTimeout(() => rejeter(new Error(`délai de ${this.delaiMaxMs} ms dépassé`)), this.delaiMaxMs);
    });
    return Promise.race([promesse, delai]).finally(() => clearTimeout(minuterie));
  }
}
