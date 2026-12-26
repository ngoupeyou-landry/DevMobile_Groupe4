import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { WorkerModule } from './worker.module';

/**
 * Point d'entrée du Worker du RAG : un processus séparé de l'API, qui lit la file des documents
 * à indexer (cadrage : « séparer les traitements asynchrones d'ingestion/OCR de l'API »).
 *
 *   npm run start:worker:dev   (développement, redémarre à chaque modification)
 *   npm run start:worker:prod  (après npm run build)
 */
async function demarrer() {
  const app = await NestFactory.createApplicationContext(WorkerModule);
  // Arrêt propre (Ctrl+C, redémarrage du serveur) : le moteur OCR est arrêté, la boucle aussi
  app.enableShutdownHooks();
  new Logger('Worker').log('Worker du RAG prêt.');
}

void demarrer();
