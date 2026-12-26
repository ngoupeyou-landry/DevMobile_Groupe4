import { createHash } from 'crypto';
import { EmbeddingProvider, normaliser } from './embedding.provider';
import { DIMENSION_EMBEDDING } from '../rag.constants';

/**
 * Embeddings FACTICES, pour les tests automatisés et le développement sans clé ni quota
 * (`EMBEDDING_PROVIDER=factice`).
 *
 * Chaque mot du texte allume quelques composantes du vecteur, choisies par une empreinte :
 * deux textes qui partagent des mots ont des vecteurs proches. Ce n'est PAS une recherche par
 * le sens (pas de synonymes), mais tout le pipeline fonctionne de bout en bout, sans réseau.
 */
export class FacticeEmbeddingProvider implements EmbeddingProvider {
  readonly modele = 'factice';

  async vectoriserPassages(textes: string[]): Promise<number[][]> {
    return textes.map((t) => this.vecteur(t));
  }

  async vectoriserQuestion(texte: string): Promise<number[]> {
    return this.vecteur(texte);
  }

  private vecteur(texte: string): number[] {
    const v: number[] = Array.from({ length: DIMENSION_EMBEDDING }, () => 0);
    const mots = texte
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((m) => m.length > 2);
    for (const mot of mots) {
      const empreinte = createHash('sha256').update(mot).digest();
      for (let i = 0; i < 4; i++) {
        v[empreinte.readUInt16BE(i * 2) % DIMENSION_EMBEDDING] += 1;
      }
    }
    // Un texte sans mot utile reçoit un vecteur non nul, pour rester comparable
    if (mots.length === 0) v[0] = 1;
    return normaliser(v);
  }
}
