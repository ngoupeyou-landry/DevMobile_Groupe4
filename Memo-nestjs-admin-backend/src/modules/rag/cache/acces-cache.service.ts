import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccesService } from '../../affectations';
import { RagCacheService } from './rag-cache.service';

const CLE_GENERATION = 'acces:generation';

/**
 * Espaces accessibles d'une personne, mis en cache (README RAG, 9 : « cache des espaces
 * accessibles, invalidé par événements »).
 *
 * Deux niveaux d'invalidation :
 * - par personne : ses affectations ou son compte changent → sa seule entrée est supprimée ;
 * - globale : un espace ou une école change (désactivation, déplacement…) → la « génération »
 *   est incrémentée, ce qui rend toutes les entrées obsolètes d'un coup, sans les parcourir.
 *
 * Une durée de vie courte borne le risque si un événement était perdu. L'ouverture d'une preuve
 * (URL signée) ne passe PAS par ce cache : elle vérifie toujours les droits en direct.
 */
@Injectable()
export class AccesCacheService {
  private readonly ttlSecondes: number;

  constructor(
    private readonly acces: AccesService,
    private readonly cache: RagCacheService,
    config: ConfigService,
  ) {
    this.ttlSecondes = Number(config.get('RAG_CACHE_ACCES_TTL')) || 120;
    // Pendant une coupure de Redis, les invalidations n'ont pas pu l'atteindre
    this.cache.surReconnexion(() => this.toutInvalider());
  }

  async findAccessibleEspaceIds(utilisateurId: string): Promise<string[]> {
    const cle = await this.cle(utilisateurId);
    const enCache = await this.cache.lireJson<string[]>(cle);
    if (Array.isArray(enCache)) return enCache;
    const espaces = await this.acces.findAccessibleEspaceIds(utilisateurId);
    await this.cache.ecrireJson(cle, espaces, this.ttlSecondes);
    return espaces;
  }

  async invaliderUtilisateur(utilisateurId: string): Promise<void> {
    await this.cache.supprimer(await this.cle(utilisateurId));
  }

  async toutInvalider(): Promise<void> {
    await this.cache.incrementer(CLE_GENERATION);
  }

  private async cle(utilisateurId: string): Promise<string> {
    const generation = (await this.cache.lire(CLE_GENERATION)) ?? '0';
    return `acces:${generation}:${utilisateurId}`;
  }
}
