import { Module } from '@nestjs/common';
import { PassageRepository } from './passage.repository';

/** Accès à la table `rag.passages`, partagé par l'API et le Worker. */
@Module({
  providers: [PassageRepository],
  exports: [PassageRepository],
})
export class RagIndexationModule {}
