import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErreurLlm, LlmClient, RequeteLlm, ResultatLlm } from './llm.client';

const URL_API = 'https://generativelanguage.googleapis.com/v1beta';

interface ReponseGemini {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string };
}

/**
 * Gemini Flash par l'API REST (`generateContent`, et `streamGenerateContent?alt=sse` pour le flux).
 *
 * - Modèle choisi par GEMINI_LLM_MODEL : les noms évoluent vite, vérifiez-le dans Google AI Studio.
 * - « Raisonnement » limité pour tenir l'objectif d'une première réponse en moins de 8 s :
 *   `thinkingLevel` pour Gemini 3 et plus, `thinkingBudget: 0` pour Gemini 2.x.
 * - Délai maximal par appel ; un appel annulé (utilisateur parti) est interrompu tout de suite.
 * - La clé reste sur le serveur et n'apparaît jamais dans les journaux, ni le texte des questions.
 */
@Injectable()
export class GeminiLlmClient implements LlmClient {
  private readonly logger = new Logger(GeminiLlmClient.name);
  readonly modele: string;
  private readonly cle: string | undefined;
  private readonly niveauReflexion: string;
  private readonly delaiMaxMs: number;

  /** `modele` : pour utiliser un autre modèle que GEMINI_LLM_MODEL (ex. reranker). */
  constructor(config: ConfigService, modele?: string) {
    this.modele = modele || config.get<string>('GEMINI_LLM_MODEL') || 'gemini-3.8-flash';
    this.cle = config.get<string>('GEMINI_API_KEY');
    this.niveauReflexion = config.get<string>('GEMINI_THINKING_LEVEL') || 'low';
    this.delaiMaxMs = Number(config.get('LLM_TIMEOUT_MS')) || 30_000;
  }

  get estConfigure(): boolean {
    return !!this.cle;
  }

  async generer(requete: RequeteLlm, signal?: AbortSignal): Promise<ResultatLlm> {
    const reponse = await this.envoyer('generateContent', requete, signal);
    const donnees = (await reponse.json()) as ReponseGemini;
    return this.versResultat(donnees, this.texteDe(donnees));
  }

  async genererFlux(requete: RequeteLlm, surJeton: (texte: string) => void, signal?: AbortSignal): Promise<ResultatLlm> {
    const reponse = await this.envoyer('streamGenerateContent?alt=sse', requete, signal);
    if (!reponse.body) throw new ErreurLlm('Flux vide renvoyé par le modèle.', true);

    let texte = '';
    let dernier: ReponseGemini = {};
    const lecteur = reponse.body.getReader();
    const decodeur = new TextDecoder();
    let tampon = '';
    try {
      for (;;) {
        const { done, value } = await lecteur.read();
        if (done) break;
        tampon += decodeur.decode(value, { stream: true });
        // Événements SSE séparés par une ligne vide ; seules les lignes « data: » nous intéressent
        let fin: number;
        while ((fin = tampon.indexOf('\n')) >= 0) {
          const ligne = tampon.slice(0, fin).trim();
          tampon = tampon.slice(fin + 1);
          if (!ligne.startsWith('data:')) continue;
          const morceau = JSON.parse(ligne.slice(5).trim()) as ReponseGemini;
          if (morceau.error) throw new ErreurLlm(`Modèle : ${morceau.error.message ?? 'erreur'}`, true);
          dernier = morceau;
          const ajout = this.texteDe(morceau);
          if (ajout) {
            texte += ajout;
            surJeton(ajout);
          }
        }
      }
    } catch (err: any) {
      if (err instanceof ErreurLlm) throw err;
      if (signal?.aborted) throw new ErreurLlm('Réponse interrompue.', false);
      throw new ErreurLlm(`Flux du modèle interrompu : ${err?.message ?? 'erreur'}`, true);
    }
    return this.versResultat(dernier, texte);
  }

  private async envoyer(methode: string, requete: RequeteLlm, signal?: AbortSignal): Promise<Response> {
    if (!this.cle) {
      throw new ErreurLlm('GEMINI_API_KEY est absente du fichier .env.', false);
    }
    const signaux = [AbortSignal.timeout(this.delaiMaxMs), ...(signal ? [signal] : [])];
    let reponse: Response;
    try {
      reponse = await fetch(`${URL_API}/models/${this.modele}:${methode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.cle },
        body: JSON.stringify(this.corps(requete)),
        signal: AbortSignal.any(signaux),
      });
    } catch (err: any) {
      if (signal?.aborted) throw new ErreurLlm('Réponse interrompue.', false);
      const delai = err?.name === 'TimeoutError';
      throw new ErreurLlm(delai ? 'Le modèle a mis trop de temps à répondre.' : `Modèle injoignable : ${err?.message}`, true);
    }
    if (!reponse.ok) {
      const detail = await this.messageErreur(reponse);
      this.logger.warn(`Gemini ${this.modele} : erreur ${reponse.status}${detail ? ` (${detail})` : ''}`);
      throw new ErreurLlm(
        `Modèle de langage : erreur ${reponse.status}${detail ? ` (${detail})` : ''}.`,
        reponse.status === 429 || reponse.status >= 500,
      );
    }
    return reponse;
  }

  private corps(requete: RequeteLlm): unknown {
    // Gemini 2.x : thinkingBudget ; Gemini 3 et plus : thinkingLevel
    const reflexion = this.modele.startsWith('gemini-2')
      ? { thinkingBudget: 0 }
      : { thinkingLevel: this.niveauReflexion };
    return {
      systemInstruction: { parts: [{ text: requete.systeme }] },
      contents: [{ role: 'user', parts: [{ text: requete.contenu }] }],
      generationConfig: {
        temperature: requete.temperature,
        maxOutputTokens: requete.maxJetonsSortie,
        thinkingConfig: reflexion,
        ...(requete.schemaJson
          ? { responseMimeType: 'application/json', responseSchema: requete.schemaJson }
          : {}),
      },
    };
  }

  /** Texte d'une réponse, sans les éventuelles parties de « raisonnement ». */
  private texteDe(donnees: ReponseGemini): string {
    return (donnees.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought)
      .map((p) => p.text ?? '')
      .join('');
  }

  private versResultat(donnees: ReponseGemini, texte: string): ResultatLlm {
    return {
      texte,
      jetonsEntree: donnees.usageMetadata?.promptTokenCount ?? null,
      jetonsSortie: donnees.usageMetadata?.candidatesTokenCount ?? null,
      raisonFin: donnees.candidates?.[0]?.finishReason ?? null,
    };
  }

  private async messageErreur(reponse: Response): Promise<string> {
    try {
      const corps = (await reponse.json()) as ReponseGemini;
      return (corps.error?.message ?? '').slice(0, 300);
    } catch {
      return '';
    }
  }
}
