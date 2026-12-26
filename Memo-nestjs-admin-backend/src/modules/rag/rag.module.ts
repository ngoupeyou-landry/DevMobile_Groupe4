import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentsModule } from '../documents';
import { AffectationsModule } from '../affectations';
import { EcolesModule } from '../ecoles';
import { UtilisateursModule } from '../utilisateurs';
import { RagIndexationModule } from './indexation/rag-indexation.module';
import { RagEmbeddingsModule } from './embeddings/rag-embeddings.module';
import { DocumentsEventsListener } from './indexation/documents-events.listener';
import { RechercheRepository } from './retrieval/recherche.repository';
import { RechercheService } from './retrieval/recherche.service';
import { RERANKER, Reranker, RerankerAucun } from './retrieval/reranker';
import { RechercheController } from './controllers/recherche.controller';
import { LLM_CLIENT, LlmClient } from './generation/llm.client';
import { GeminiLlmClient } from './generation/gemini-llm.client';
import { FacticeLlmClient } from './generation/factice-llm.client';
import { ConversationEntity } from './conversation/entities/conversation.entity';
import { MessageEntity } from './conversation/entities/message.entity';
import { ConversationRepository } from './conversation/conversation.repository';
import { ConversationService } from './conversation/conversation.service';
import { ConversationsController } from './controllers/conversations.controller';
import { PreuveService } from './preuve/preuve.service';
import { CitationsController } from './controllers/citations.controller';
import { RerankerGemini } from './retrieval/reranker-gemini';
import { RagCacheService } from './cache/rag-cache.service';
import { AccesCacheService } from './cache/acces-cache.service';
import { AccesEventsListener } from './cache/acces-events.listener';
import { QuotaRepository } from './quota/quota.repository';
import { QuotaService } from './quota/quota.service';
import { QuotaController } from './controllers/quota.controller';
import { SyncService } from './sync/sync.service';
import { SyncController } from './controllers/sync.controller';

/**
 * RAG côté API (l'indexation tourne dans le Worker : voir RagIngestionModule).
 * - garde les passages en phase avec les documents (suppression, publication, déplacement) ;
 * - recherche hybride filtrée par les droits (étape 3), avec filtres pour la recherche directe ;
 * - réponses citées et historique des conversations (étape 4) ;
 * - ouverture de la preuve d'une citation (étape 5) ;
 * - quota de questions, reranker Gemini (facultatif) et caches (étape 7) ;
 * - synchronisation mobile : historique, questions posées hors ligne, texte pour la recherche
 *   locale (étape 8 ; les fichiers sont servis par Documents).
 *
 * Le RAG ne dépend ni de Rôles, ni de Permissions : il reçoit les droits sous forme d'une liste
 * d'espaces, calculée par Affectations.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([ConversationEntity, MessageEntity]),
    DocumentsModule,
    AffectationsModule,
    EcolesModule,
    UtilisateursModule,
    RagIndexationModule,
    RagEmbeddingsModule,
  ],
  controllers: [RechercheController, ConversationsController, CitationsController, QuotaController, SyncController],
  providers: [
    DocumentsEventsListener,
    RechercheRepository,
    RechercheService,
    ConversationRepository,
    ConversationService,
    PreuveService,
    RagCacheService,
    AccesCacheService,
    AccesEventsListener,
    QuotaRepository,
    QuotaService,
    SyncService,
    {
      provide: RERANKER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): Reranker => {
        const choix = config.get<string>('RERANKER') || 'aucun';
        if (choix !== 'gemini') return new RerankerAucun();
        if (!config.get<string>('GEMINI_API_KEY')) {
          new Logger('RagModule').warn('RERANKER=gemini sans GEMINI_API_KEY : ordre RRF utilisé.');
          return new RerankerAucun();
        }
        // Toujours enveloppé par RerankerProtege (délai, coupe-circuit) dans RechercheService
        const modele = config.get<string>('GEMINI_RERANKER_MODEL') || undefined;
        return new RerankerGemini(new GeminiLlmClient(config, modele));
      },
    },
    {
      provide: LLM_CLIENT,
      inject: [ConfigService],
      useFactory: (config: ConfigService): LlmClient => {
        if ((config.get<string>('LLM_PROVIDER') || 'gemini') === 'factice') {
          new Logger('RagModule').warn('LLM_PROVIDER=factice : réponses de test, sans modèle de langage réel.');
          return new FacticeLlmClient();
        }
        return new GeminiLlmClient(config);
      },
    },
  ],
  exports: [RechercheService, ConversationService, QuotaService],
})
export class RagModule {}
