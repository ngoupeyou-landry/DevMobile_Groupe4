import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AuditLectureService } from './audit-lecture.service';
import { PaginatedAuditDto, QueryAuditDto, VerificationAuditDto } from './dto/audit.dto';
import { Permissions } from '../../shared/decorators/permissions.decorator';
import { Perimetre } from '../../shared/decorators/perimetre.decorator';
import { PerimetreAppelant } from '../../shared/acces/perimetre';

/**
 * Journal d'audit (portail Angular). Lecture seule : il n'existe AUCUNE route pour modifier ou
 * supprimer une entrée. Réservé aux administrateurs (école : la sienne ; plateforme : tout).
 */
@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly service: AuditLectureService) {}

  @Get()
  @Permissions()
  @ApiOperation({ summary: 'Journal d’audit, du plus récent au plus ancien' })
  @ApiResponse({ status: 200, type: PaginatedAuditDto })
  @ApiResponse({ status: 403, description: 'Réservé aux administrateurs' })
  lister(@Query() query: QueryAuditDto, @Perimetre() perimetre: PerimetreAppelant): Promise<PaginatedAuditDto> {
    return this.service.lister(query, perimetre);
  }

  @Get('verification')
  @Permissions()
  @ApiOperation({ summary: 'Vérifier que le journal n’a pas été altéré (chaîne d’empreintes)' })
  @ApiResponse({ status: 200, type: VerificationAuditDto })
  verifier(@Perimetre() perimetre: PerimetreAppelant): Promise<VerificationAuditDto> {
    return this.service.verifier(perimetre);
  }
}
