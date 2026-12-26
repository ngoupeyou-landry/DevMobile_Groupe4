import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

/** Où vit le cache : Redis (partagé entre instances), mémoire du processus, ou désactivé. */
export type ModeCache = 'redis' | 'memoire' | 'aucun';

interface EntreeMemoire {
  valeur: string;
  expireA: number;
}

/** Au-delà, les plus anciennes entrées du cache mémoire sont retirées. */
const TAILLE_MAX_MEMOIRE = 5000;

/**
 * Cache du RAG (README RAG, 9) : droits d'accès et vecteurs des questions.
 *
 * Règle d'or : le cache n'est JAMAIS une cause de panne. Si Redis est absent ou tombe, le cache
 * bascule sur la mémoire du processus ; aucune méthode ne lève d'erreur. Au pire, on recalcule.
 */
@Injectable()
export class RagCacheService implements OnModuleDestroy {
  private readonly logger = new Logger(RagCacheService.name);
  private readonly memoire = new Map<string, EntreeMemoire>();
  private redis: Redis | null = null;
  private redisDisponible = false;
  private panneSignalee = false;
  private readonly rappelsReconnexion: (() => Promise<unknown>)[] = [];
  readonly mode: ModeCache;

  constructor(config: ConfigService) {
    const mode = (config.get<string>('RAG_CACHE') || 'redis') as ModeCache;
    this.mode = mode;
    if (mode === 'redis') this.connecter(config);
  }

  async lire(cle: string): Promise<string | null> {
    if (this.mode === 'aucun') return null;
    if (this.redisDisponible && this.redis) {
      try {
        return await this.redis.get(cle);
      } catch (err: any) {
        this.signalerPanne(err);
      }
    }
    const entree = this.memoire.get(cle);
    if (!entree) return null;
    if (entree.expireA <= Date.now()) {
      this.memoire.delete(cle);
      return null;
    }
    return entree.valeur;
  }

  async ecrire(cle: string, valeur: string, ttlSecondes: number): Promise<void> {
    if (this.mode === 'aucun') return;
    if (this.redisDisponible && this.redis) {
      try {
        await this.redis.set(cle, valeur, 'EX', ttlSecondes);
        return;
      } catch (err: any) {
        this.signalerPanne(err);
      }
    }
    if (this.memoire.size >= TAILLE_MAX_MEMOIRE) {
      const plusAncienne = this.memoire.keys().next().value;
      if (plusAncienne !== undefined) this.memoire.delete(plusAncienne);
    }
    this.memoire.set(cle, { valeur, expireA: Date.now() + ttlSecondes * 1000 });
  }

  async supprimer(cle: string): Promise<void> {
    this.memoire.delete(cle);
    if (this.redisDisponible && this.redis) {
      try {
        await this.redis.del(cle);
      } catch (err: any) {
        this.signalerPanne(err);
      }
    }
  }

  /** Incrémente un compteur (génération d'invalidation) ; renvoie la nouvelle valeur. */
  async incrementer(cle: string): Promise<number> {
    if (this.redisDisponible && this.redis) {
      try {
        return await this.redis.incr(cle);
      } catch (err: any) {
        this.signalerPanne(err);
      }
    }
    const actuel = Number((await this.lire(cle)) ?? 0) + 1;
    this.memoire.set(cle, { valeur: String(actuel), expireA: Number.MAX_SAFE_INTEGER });
    return actuel;
  }

  /** Action à refaire à chaque (re)connexion à Redis (ex. invalider les droits en cache). */
  surReconnexion(rappel: () => Promise<unknown>): void {
    this.rappelsReconnexion.push(rappel);
  }

  /** Lit en JSON ; une valeur illisible est traitée comme absente. */
  async lireJson<T>(cle: string): Promise<T | null> {
    const brut = await this.lire(cle);
    if (brut === null) return null;
    try {
      return JSON.parse(brut) as T;
    } catch {
      return null;
    }
  }

  async ecrireJson(cle: string, valeur: unknown, ttlSecondes: number): Promise<void> {
    await this.ecrire(cle, JSON.stringify(valeur), ttlSecondes);
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) await this.redis.quit().catch(() => undefined);
  }

  private connecter(config: ConfigService): void {
    this.redis = new Redis({
      host: config.get<string>('REDIS_HOST'),
      port: Number(config.get('REDIS_PORT')),
      password: config.get<string>('REDIS_PASSWORD') || undefined,
      keyPrefix: 'memo:rag:',
      lazyConnect: true,
      // Pas de file d'attente : sans Redis, on passe tout de suite à la mémoire
      enableOfflineQueue: false,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      retryStrategy: (essai) => Math.min(essai * 1000, 30_000),
    });
    this.redis.on('ready', () => {
      if (this.redisDisponible) return;
      this.logger.log('Cache RAG : Redis connecté.');
      this.redisDisponible = true;
      this.panneSignalee = false;
      // Ce qui a changé pendant la coupure n'a pas pu invalider les entrées de Redis
      for (const rappel of this.rappelsReconnexion) void rappel().catch(() => undefined);
    });
    this.redis.on('error', (err) => this.signalerPanne(err));
    this.redis.on('end', () => (this.redisDisponible = false));
    this.redis.connect().catch((err) => this.signalerPanne(err));
  }

  /** Un seul message par coupure, pour ne pas inonder les journaux. */
  private signalerPanne(err: any): void {
    if (this.redisDisponible || !this.panneSignalee) {
      this.logger.warn(`Cache RAG : Redis indisponible (${err?.message ?? 'erreur'}), cache en mémoire utilisé.`);
      this.panneSignalee = true;
    }
    this.redisDisponible = false;
  }
}
