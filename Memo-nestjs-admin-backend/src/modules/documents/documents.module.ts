import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DocumentEntity } from './entities/document.entity';
import { DocumentVersion } from './entities/document-version.entity';
import { DocumentRepository } from './repositories/document.repository';
import { StockageDocumentsService } from './services/stockage-documents.service';
import { FileTraitementService } from './services/file-traitement.service';
import { DocumentsService } from './documents.service';
import { DocumentsController } from './controllers/documents.controller';
import { SyncDocumentsController } from './controllers/sync-documents.controller';
import { SyncDocumentsService } from './services/sync-documents.service';
import { VersionsBloqueesTask } from './tasks/versions-bloquees.task';
import { AffectationsModule } from '../affectations';
import { EspacesDocumentairesModule } from '../espaces-documentaires';

/**
 * Module « Documents » : dépôt, versions, métadonnées, stockage, file de traitement, et
 * synchronisation des fichiers pour le hors ligne (application mobile).
 *
 * Il est consommé par le RAG (FileTraitementService) et ne dépend jamais de lui : le RAG appelle
 * Documents, Documents annonce ses changements par des événements `document.*`.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([DocumentEntity, DocumentVersion]),
    AffectationsModule,
    EspacesDocumentairesModule,
  ],
  controllers: [DocumentsController, SyncDocumentsController],
  providers: [
    DocumentRepository,
    StockageDocumentsService,
    FileTraitementService,
    DocumentsService,
    VersionsBloqueesTask,
    SyncDocumentsService,
  ],
  exports: [DocumentsService, FileTraitementService],
})
export class DocumentsModule {}
