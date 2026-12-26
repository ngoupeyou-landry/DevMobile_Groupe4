import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EntreeAudit } from './entities/entree-audit.entity';
import { AuditRepository } from './audit.repository';
import { AuditService } from './audit.service';
import { AuditEventsListener } from './listeners/audit-events.listener';

/**
 * Écriture de l'audit : écoute les événements et les enregistre. Ne dépend d'AUCUN autre
 * module : il est chargé par l'API ET par le Worker (événements d'indexation).
 */
@Module({
  imports: [TypeOrmModule.forFeature([EntreeAudit])],
  providers: [AuditRepository, AuditService, AuditEventsListener],
  exports: [AuditRepository, AuditService],
})
export class AuditEcritureModule {}
