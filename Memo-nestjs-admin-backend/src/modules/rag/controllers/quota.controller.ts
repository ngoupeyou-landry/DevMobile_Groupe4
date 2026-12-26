import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { QuotaService } from '../quota/quota.service';
import { EtatQuotaDto } from '../dto/quota.dto';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission } from '../../../shared/enums/permission.enum';
import { Perimetre } from '../../../shared/decorators/perimetre.decorator';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

@ApiTags('rag')
@ApiBearerAuth()
@Controller('rag/quota')
export class QuotaController {
  constructor(private readonly quota: QuotaService) {}

  @Get('moi')
  @Permissions(Permission.INTERROGER)
  @ApiOperation({ summary: 'Mon quota de questions pour le mois en cours (application mobile)' })
  @ApiResponse({ status: 200, type: EtatQuotaDto })
  etat(@Perimetre() perimetre: PerimetreAppelant): Promise<EtatQuotaDto> {
    return this.quota.etat(perimetre);
  }
}
