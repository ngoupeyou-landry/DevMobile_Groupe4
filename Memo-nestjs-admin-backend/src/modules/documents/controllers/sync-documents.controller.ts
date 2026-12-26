import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SyncDocumentsService } from '../services/sync-documents.service';
import {
  DemanderTelechargementsDto,
  EspaceHorsLigneDto,
  SynchroniserDocumentsDto,
  SynchronisationDocumentsDto,
  TelechargementDto,
} from '../dto/sync-documents.dto';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission } from '../../../shared/enums/permission.enum';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';

/** Synchronisation des FICHIERS pour le hors ligne (application mobile). */
@ApiTags('sync')
@ApiBearerAuth()
@Controller('sync')
export class SyncDocumentsController {
  constructor(private readonly service: SyncDocumentsService) {}

  @Get('espaces')
  @Permissions(Permission.INTERROGER)
  @ApiOperation({ summary: 'Espaces téléchargeables, avec nombre et taille des documents' })
  @ApiResponse({ status: HttpStatus.OK, type: [EspaceHorsLigneDto] })
  espaces(@CurrentUser('id') utilisateurId: string): Promise<EspaceHorsLigneDto[]> {
    return this.service.espaces(utilisateurId);
  }

  @Post('documents')
  @HttpCode(HttpStatus.OK)
  @Permissions(Permission.INTERROGER)
  @ApiOperation({ summary: 'Synchronisation différentielle : quoi télécharger, mettre à jour, effacer' })
  @ApiResponse({ status: HttpStatus.OK, type: SynchronisationDocumentsDto })
  synchroniser(
    @Body() dto: SynchroniserDocumentsDto,
    @CurrentUser('id') utilisateurId: string,
  ): Promise<SynchronisationDocumentsDto> {
    return this.service.synchroniser(utilisateurId, dto);
  }

  @Post('documents/telechargements')
  @HttpCode(HttpStatus.OK)
  @Permissions(Permission.INTERROGER)
  @ApiOperation({ summary: 'URL signées (5 min) pour télécharger des fichiers, 20 au plus par appel' })
  @ApiResponse({ status: HttpStatus.OK, type: [TelechargementDto] })
  telechargements(
    @Body() dto: DemanderTelechargementsDto,
    @CurrentUser('id') utilisateurId: string,
  ): Promise<TelechargementDto[]> {
    return this.service.telechargements(utilisateurId, dto.version_ids);
  }
}
