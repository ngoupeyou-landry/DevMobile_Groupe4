import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RagModule } from '../rag';
import { DocumentsModule } from '../documents';
import { UtilisateursModule } from '../utilisateurs';
import { Signalement } from './entities/signalement.entity';
import { SignalementRepository } from './signalement.repository';
import { SignalementsService } from './signalements.service';
import { SignalementsController } from './signalements.controller';

/**
 * Module « Signalements ». Il dépend du RAG (lecture du contexte d'un message) ; le RAG ne le
 * connaît pas. L'audit est alimenté par ses événements `signalement.*`.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Signalement]), RagModule, DocumentsModule, UtilisateursModule],
  controllers: [SignalementsController],
  providers: [SignalementRepository, SignalementsService],
})
export class SignalementsModule {}
