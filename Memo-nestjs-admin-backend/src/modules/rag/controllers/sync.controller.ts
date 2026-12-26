import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ConversationService } from '../conversation/conversation.service';
import { SyncService } from '../sync/sync.service';
import {
  EnvoyerFileDto,
  PassagesHorsLigneDto,
  QuerySyncConversationsDto,
  ResultatsFileDto,
  SynchronisationConversationsDto,
} from '../dto/sync.dto';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission } from '../../../shared/enums/permission.enum';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Perimetre } from '../../../shared/decorators/perimetre.decorator';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

/**
 * Synchronisation mobile côté RAG : historique, questions posées hors ligne, texte des documents
 * pour la recherche locale. Les fichiers eux-mêmes sont servis par Documents (`/sync/documents`).
 */
@ApiTags('sync')
@ApiBearerAuth()
@Controller('sync')
export class SyncController {
  constructor(
    private readonly conversations: ConversationService,
    private readonly sync: SyncService,
  ) {}

  @Get('conversations')
  @Permissions(Permission.CONSULTER_HISTORIQUE)
  @ApiOperation({ summary: 'Historique modifié depuis le curseur (conversations supprimées comprises)' })
  @ApiResponse({ status: HttpStatus.OK, type: SynchronisationConversationsDto })
  conversationsModifiees(
    @Query() query: QuerySyncConversationsDto,
    @CurrentUser('id') utilisateurId: string,
  ): Promise<SynchronisationConversationsDto> {
    return this.conversations.synchroniser(utilisateurId, query.curseur);
  }

  @Post('questions')
  @HttpCode(HttpStatus.OK)
  @Permissions(Permission.INTERROGER)
  @ApiOperation({ summary: 'Envoyer les questions posées hors ligne (quota compté maintenant)' })
  @ApiResponse({ status: HttpStatus.OK, type: ResultatsFileDto })
  async envoyerFile(@Body() dto: EnvoyerFileDto, @Perimetre() perimetre: PerimetreAppelant): Promise<ResultatsFileDto> {
    return { resultats: await this.sync.traiterFile(perimetre, dto.questions) };
  }

  @Get('versions/:versionId/passages')
  @Permissions(Permission.INTERROGER)
  @ApiOperation({ summary: 'Texte d’un document, découpé en passages, pour la recherche hors ligne' })
  @ApiResponse({ status: HttpStatus.OK, type: PassagesHorsLigneDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Document non disponible' })
  passages(
    @Param('versionId', ParseUUIDPipe) versionId: string,
    @CurrentUser('id') utilisateurId: string,
  ): Promise<PassagesHorsLigneDto> {
    return this.sync.passagesHorsLigne(utilisateurId, versionId);
  }
}
