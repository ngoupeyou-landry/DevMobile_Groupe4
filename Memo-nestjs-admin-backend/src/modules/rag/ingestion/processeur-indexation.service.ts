import {
  Inject,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENEMENTS, EvenementErreurIndexation } from '../../../shared/events/noms-evenements';
import { FileTraitementService, VersionReservee } from '../../documents';
import { PipelineIndexationService } from './pipeline-indexation.service';
import { ErreurDefinitive } from './erreurs';
import { EMBEDDING_PROVIDER, EmbeddingProvider } from '../embeddings/embedding.provider';
import { GeminiEmbeddingProvider } from '../embeddings/gemini-embedding.provider';

/**
 * Boucle du Worker : interroge la file à intervalle régulier (JOB_POLL_INTERVAL_MS), réserve une
 * version, l'indexe, puis recommence tant qu'il en reste. Une seule version à la fois par Worker ;
 * plusieurs Workers peuvent tourner en parallèle grâce à `SKIP LOCKED`.
 */
@Injectable()
export class ProcesseurIndexationService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(ProcesseurIndexationService.name);
  private readonly intervalle: number;
  private minuterie: ReturnType<typeof setInterval> | null = null;
  private enCours = false;
  private arret = false;

  constructor(
    private readonly fileTraitement: FileTraitementService,
    private readonly pipeline: PipelineIndexationService,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
    config: ConfigService,
    private readonly eventEmitter: EventEmitter2,
  ) {
    this.intervalle = Number(config.get('JOB_POLL_INTERVAL_MS')) || 5000;
  }

  onApplicationBootstrap(): void {
    if (this.embeddings instanceof GeminiEmbeddingProvider && !this.embeddings.estConfigure) {
      this.logger.error(
        'GEMINI_API_KEY est absente du .env : le Worker ne traitera aucun document. ' +
          'Ajoutez la clé, ou EMBEDDING_PROVIDER=factice pour tester sans clé.',
      );
      return;
    }
    this.logger.log(`Worker d’indexation démarré (modèle ${this.embeddings.modele}, file lue toutes les ${this.intervalle / 1000} s)`);
    this.minuterie = setInterval(() => void this.tour(), this.intervalle);
    void this.tour();
  }

  onApplicationShutdown(): void {
    this.arret = true;
    if (this.minuterie) clearInterval(this.minuterie);
  }

  /** Traite les versions en attente jusqu'à vider la file (sans chevauchement entre deux tours). */
  async tour(): Promise<void> {
    if (this.enCours || this.arret) return;
    this.enCours = true;
    try {
      while (!this.arret) {
        const version = await this.fileTraitement.reserverProchaineVersion();
        if (!version) break;
        await this.traiter(version);
      }
    } catch (err: any) {
      // Base injoignable, par exemple : on réessaiera au prochain tour
      this.logger.error(`Lecture de la file impossible : ${err?.message}`);
    } finally {
      this.enCours = false;
    }
  }

  private async traiter(version: VersionReservee): Promise<void> {
    this.logger.log(`Indexation de la version ${version.versionId} (essai ${version.tentatives})`);
    try {
      const bilan = await this.pipeline.indexer(version);
      this.logger.log(
        `Version ${version.versionId} disponible : ${bilan.passages} passages, ${bilan.pages} page(s) dont ${bilan.pagesOcr} en OCR, ` +
          `${Math.round(bilan.dureeMs / 1000)} s${bilan.recuperable ? '' : ' (non interrogeable : document non publié ou supprimé)'}`,
      );
    } catch (err: any) {
      const definitive = err instanceof ErreurDefinitive;
      // Jamais le contenu du document dans les journaux : seulement le message technique
      const message = err?.message ?? 'Erreur inconnue';
      this.logger.warn(`Échec de l’indexation de ${version.versionId} : ${message}`);
      const abandon = await this.fileTraitement
        .marquerErreur(version.versionId, message, definitive)
        .catch((e) => {
          this.logger.error(`Impossible d’enregistrer l’échec : ${e?.message}`);
          return false;
        });
      if (abandon) {
        // Audit et (plus tard) notification à la personne qui a déposé le document
        const evenement: EvenementErreurIndexation = {
          documentId: version.documentId,
          versionId: version.versionId,
          espaceId: version.espaceId,
          ecoleId: version.ecoleId,
          titre: version.titre,
          erreur: message.slice(0, 300),
          definitive,
        };
        this.eventEmitter.emit(EVENEMENTS.DOCUMENT_ERREUR_INDEXATION, evenement);
      }
    }
  }
}
