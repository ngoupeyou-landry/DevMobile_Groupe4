import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CacheModule } from '@nestjs/cache-manager';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';

import { validationSchema } from './config/validation.schema';
import { configurationTypeOrm } from './database/typeorm.config';
import { HealthModule } from './health/health.module';
import { AuthModule, JwtAuthGuard } from './modules/auth';
import { EcolesModule } from './modules/ecoles';
import { UtilisateursModule } from './modules/utilisateurs';
import { EspacesDocumentairesModule } from './modules/espaces-documentaires';
import { RolesModule } from './modules/roles';
import { AffectationsModule } from './modules/affectations';
import { DocumentsModule } from './modules/documents';
import { RagModule } from './modules/rag';
import { AuditModule } from './modules/audit';
import { SignalementsModule } from './modules/signalements';
import { SupabaseModule } from './shared/supabase';
import { PermissionGuard } from './shared/guards/permission.guard';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema,
    }),
    LoggerModule.forRoot({
      pinoHttp: {
        autoLogging: true,
      },
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => configurationTypeOrm(config),
    }),
    CacheModule.registerAsync({
      isGlobal: true,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        host: config.get<string>('REDIS_HOST'),
        port: config.get<number>('REDIS_PORT'),
        ttl: 300,
      }),
    }),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => [
        {
          ttl: (config.get<number>('THROTTLE_TTL') || 60) * 1000,
          limit: config.get<number>('THROTTLE_LIMIT') || 30,
        },
      ],
    }),
    HealthModule,
    SupabaseModule,

    // Modules métier (du bas vers le haut des couches : un module n'appelle que ceux d'en dessous)
    EcolesModule,
    EspacesDocumentairesModule,
    RolesModule,
    AffectationsModule,
    UtilisateursModule,
    AuthModule,
    DocumentsModule,
    // RAG côté API : synchronisation des passages avec les documents (l'indexation tourne dans le Worker)
    RagModule,
    // Consommateurs : signalements (lisent le RAG) et audit (écoute les événements de tous)
    SignalementsModule,
    AuditModule,
  ],
  providers: [
    // Ordre d'exécution : limitation de débit → authentification (jeton) → autorisation (affectations)
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionGuard },
  ],
})
export class AppModule {}
