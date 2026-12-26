import { LlmClient, RequeteLlm, ResultatLlm } from './llm.client';

/**
 * Modèle de langage FACTICE (`LLM_PROVIDER=factice`), pour les tests et le développement sans
 * clé ni quota. Il ne « comprend » rien : il reprend la première phrase du premier passage et
 * la cite par [1]. Assez pour faire tourner tout le circuit : flux, citations, historique.
 */
export class FacticeLlmClient implements LlmClient {
  readonly modele = 'factice';

  async generer(requete: RequeteLlm): Promise<ResultatLlm> {
    return { texte: this.repondre(requete), jetonsEntree: null, jetonsSortie: null, raisonFin: 'STOP' };
  }

  async genererFlux(requete: RequeteLlm, surJeton: (texte: string) => void): Promise<ResultatLlm> {
    const texte = this.repondre(requete);
    for (const mot of texte.split(/(?<= )/)) {
      surJeton(mot);
      await new Promise((r) => setTimeout(r, 15));
    }
    return { texte, jetonsEntree: null, jetonsSortie: null, raisonFin: 'STOP' };
  }

  private repondre(requete: RequeteLlm): string {
    // Demande de reformulation : renvoie la question telle quelle
    const question = /<derniere_question>([\s\S]*?)<\/derniere_question>/.exec(requete.contenu);
    if (question) return question[1].trim();

    const passage = /<passage n="1"[^>]*>([\s\S]*?)<\/passage>/.exec(requete.contenu);
    if (!passage) return 'PREUVE_INSUFFISANTE';
    const phrase = passage[1].trim().split(/(?<=[.!?])\s/)[0].slice(0, 300);
    return `D’après les documents : ${phrase} [1]`;
  }
}
