import { Module } from '@nestjs/common';
import { DocumentsModule } from '../../documents';
import { RagIndexationModule } from '../indexation/rag-indexation.module';
import { RagEmbeddingsModule } from '../embeddings/rag-embeddings.module';
import { OcrService } from './ocr.service';
import { ExtractionService } from './extraction.service';
import { PipelineIndexationService } from './pipeline-indexation.service';
import { ProcesseurIndexationService } from './processeur-indexation.service';

/**
 * Phase 1 du RAG : préparer les documents. Chargé UNIQUEMENT par le Worker (src/worker.ts),
 * jamais par l'API : l'OCR et la vectorisation ne doivent pas ralentir les réponses.
 */
@Module({
  imports: [DocumentsModule, RagIndexationModule, RagEmbeddingsModule],
  providers: [OcrService, ExtractionService, PipelineIndexationService, ProcesseurIndexationService],
})
export class RagIngestionModule {}
