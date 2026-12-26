import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EmbeddingProvider,
  ErreurEmbeddings,
  normaliser,
} from './embedding.provider';
import { DIMENSION_EMBEDDING, TAILLE_LOT_EMBEDDINGS } from '../rag.constants';

const URL_API = 'https://generativelanguage.googleapis.com/v1beta';
const DELAI_MAX_APPEL_MS = 30_000;
const ESSAIS_MAX = 3;

type TacheEmbedding = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

/**
 * Embeddings Gemini (`gemini-embedding-001` par défaut), appelés directement par l'API REST.
 * - dimension réduite à 768 (`outputDimensionality`), puis vecteurs normalisés ;
 * - type de tâche différent pour les passages et pour les questions ;
 * - par lots de 100 ; nouvel essai avec délai si le service est saturé (429) ou indisponible (5xx).
 * La clé reste sur le serveur et n'apparaît jamais dans les journaux.
 */
@Injectable()
export class GeminiEmbeddingProvider implements EmbeddingProvider {
  private readonly logger = new Logger(GeminiEmbeddingProvider.name);
  readonly modele: string;
  private readonly cle: string | undefined;

  constructor(config: ConfigService) {
    this.modele = config.get<string>('GEMINI_EMBEDDING_MODEL') || 'gemini-embedding-001';
    this.cle = config.get<string>('GEMINI_API_KEY');
  }

  get estConfigure(): boolean {
    return !!this.cle;
  }

  async vectoriserPassages(textes: string[], titre?: string): Promise<number[][]> {
    const resultat: number[][] = [];
    for (let i = 0; i < textes.length; i += TAILLE_LOT_EMBEDDINGS) {
      const lot = textes.slice(i, i + TAILLE_LOT_EMBEDDINGS);
      resultat.push(...(await this.appelerLot(lot, 'RETRIEVAL_DOCUMENT', titre)));
    }
    return resultat;
  }

  async vectoriserQuestion(texte: string): Promise<number[]> {
    const [vecteur] = await this.appelerLot([texte], 'RETRIEVAL_QUERY');
    return vecteur;
  }

  private async appelerLot(textes: string[], tache: TacheEmbedding, titre?: string): Promise<number[][]> {
    if (!this.cle) {
      throw new ErreurEmbeddings('GEMINI_API_KEY est absente du fichier .env.', false);
    }
    const corps = {
      requests: textes.map((texte) => ({
        model: `models/${this.modele}`,
        content: { parts: [{ text: texte }] },
        taskType: tache,
        outputDimensionality: DIMENSION_EMBEDDING,
        ...(tache === 'RETRIEVAL_DOCUMENT' && titre ? { title: titre.slice(0, 200) } : {}),
      })),
    };

    for (let essai = 1; ; essai++) {
      const reponse = await this.envoyer(corps);
      if (reponse.ok) {
        const donnees = (await reponse.json()) as { embeddings?: { values?: number[] }[] };
        const vecteurs = (donnees.embeddings ?? []).map((e) => e.values ?? []);
        if (vecteurs.length !== textes.length || vecteurs.some((v) => v.length !== DIMENSION_EMBEDDING)) {
          throw new ErreurEmbeddings(
            `Réponse inattendue du service d’embeddings (${vecteurs.length} vecteurs, dimension ${vecteurs[0]?.length ?? 0}).`,
            false,
          );
        }
        return vecteurs.map(normaliser);
      }

      const temporaire = reponse.status === 429 || reponse.status >= 500;
      const detail = await this.messageErreur(reponse);
      if (!temporaire || essai >= ESSAIS_MAX) {
        throw new ErreurEmbeddings(`Service d’embeddings : erreur ${reponse.status}${detail ? ` (${detail})` : ''}.`, temporaire);
      }
      const attente = 2000 * 2 ** (essai - 1);
      this.logger.warn(`Embeddings : erreur ${reponse.status}, nouvel essai dans ${attente / 1000} s`);
      await new Promise((r) => setTimeout(r, attente));
    }
  }

  private async envoyer(corps: unknown): Promise<Response> {
    try {
      return await fetch(`${URL_API}/models/${this.modele}:batchEmbedContents`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.cle as string },
        body: JSON.stringify(corps),
        signal: AbortSignal.timeout(DELAI_MAX_APPEL_MS),
      });
    } catch (err: any) {
      throw new ErreurEmbeddings(`Service d’embeddings injoignable : ${err?.name === 'TimeoutError' ? 'délai dépassé' : err?.message}`, true);
    }
  }

  /** Message d'erreur de l'API, sans jamais renvoyer la clé ni le texte envoyé. */
  private async messageErreur(reponse: Response): Promise<string> {
    try {
      const corps = (await reponse.json()) as { error?: { message?: string } };
      return (corps.error?.message ?? '').slice(0, 300);
    } catch {
      return '';
    }
  }
}
