import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Espace } from './entities/espace.entity';
import { TypeEspace } from './entities/type-espace.entity';
import { EcoleRef } from './entities/ecole-ref.entity';
import { DocumentRef } from './entities/document-ref.entity';
import { EspaceRepository } from './repositories/espace.repository';
import { TypeEspaceRepository } from './repositories/type-espace.repository';
import { EspacesDocumentairesService } from './espaces-documentaires.service';
import { EspacesDocumentairesController } from './controllers/espaces-documentaires.controller';
import { EcoleEventsListener } from './listeners/ecole-events.listener';
import { DocumentEventsListener } from './listeners/document-events.listener';

@Module({
  imports: [
    TypeOrmModule.forFeature([Espace, TypeEspace, EcoleRef, DocumentRef]),
  ],
  controllers: [EspacesDocumentairesController],
  providers: [
    EspaceRepository,
    TypeEspaceRepository,
    EspacesDocumentairesService,
    EcoleEventsListener,
    DocumentEventsListener,
  ],
  exports: [EspacesDocumentairesService],
})
export class EspacesDocumentairesModule {}

