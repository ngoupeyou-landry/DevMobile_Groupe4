import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { validationSchema } from './config/validation.schema';
import { configurationTypeOrm } from './database/typeorm.config';
import { SupabaseModule } from './shared/supabase';
import { RagIngestionModule } from './modules/rag';
import { AuditEcritureModule } from './modules/audit';

/**
 * Contexte réduit du Worker (README RAG, 4.1) : configuration, base, stockage, indexation et
 * écriture de l'audit.
 * Pas de serveur HTTP, pas de contrôleurs exposés. Même base et même stockage que l'API.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validationSchema }),
    // Le Worker traite un document à la fois : un petit pool suffit
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => configurationTypeOrm(config, 3),
    }),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    SupabaseModule,
    RagIngestionModule,
    // Trace l'indexation (document.indexe, document.erreur_indexation), émise dans ce processus
    AuditEcritureModule,
  ],
})
export class WorkerModule {}
