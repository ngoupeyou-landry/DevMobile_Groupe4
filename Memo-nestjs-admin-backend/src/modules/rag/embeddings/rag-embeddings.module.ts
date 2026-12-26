import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EMBEDDING_PROVIDER, EmbeddingProvider } from './embedding.provider';
import { GeminiEmbeddingProvider } from './gemini-embedding.provider';
import { FacticeEmbeddingProvider } from './factice-embedding.provider';

/**
 * Choix du service d'embeddings par la variable `EMBEDDING_PROVIDER` :
 * « gemini » (défaut) ou « factice » (tests, développement hors ligne).
 * Utilisé par le Worker (indexation) et, plus tard, par l'API (vecteur de la question).
 */
@Module({
  providers: [
    {
      provide: EMBEDDING_PROVIDER,
      inject: [ConfigService],
      useFactory: (config: ConfigService): EmbeddingProvider => {
        const choix = config.get<string>('EMBEDDING_PROVIDER') || 'gemini';
        if (choix === 'factice') {
          new Logger('RagEmbeddings').warn(
            'EMBEDDING_PROVIDER=factice : vecteurs de test, la recherche par le sens ne sera pas réelle.',
          );
          return new FacticeEmbeddingProvider();
        }
        return new GeminiEmbeddingProvider(config);
      },
    },
  ],
  exports: [EMBEDDING_PROVIDER],
})
export class RagEmbeddingsModule {}
