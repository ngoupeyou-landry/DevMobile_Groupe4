import { Module } from '@nestjs/common';
import { UtilisateursModule } from '../utilisateurs';
import { AuditEcritureModule } from './audit-ecriture.module';
import { AuditLectureService } from './audit-lecture.service';
import { AuditController } from './audit.controller';

/**
 * Module « Audit » côté API : écriture (événements) + consultation par le portail.
 * Le Worker ne charge que `AuditEcritureModule`.
 */
@Module({
  imports: [AuditEcritureModule, UtilisateursModule],
  controllers: [AuditController],
  providers: [AuditLectureService],
  exports: [AuditEcritureModule],
})
export class AuditModule {}
