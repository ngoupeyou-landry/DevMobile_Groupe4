import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { ConversationService, EvenementFlux } from '../conversation/conversation.service';
import { StatutMessage } from '../conversation/entities/statut-message.enum';
import {
  ConversationDetailDto,
  MessageDto,
  PaginatedConversationsDto,
  PoserQuestionDto,
  QueryConversationsDto,
  RenommerConversationDto,
} from '../dto/conversation.dto';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission } from '../../../shared/enums/permission.enum';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Perimetre } from '../../../shared/decorators/perimetre.decorator';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

/**
 * Chat RAG et historique, consommés par l'application MOBILE (le portail web n'a pas de chat).
 *
 * Poser une question exige `interroger` sur au moins un espace ; consulter l'historique exige
 * `consulter_historique`. Chacun ne voit que SES conversations.
 */
@ApiTags('rag')
@ApiBearerAuth()
@Controller('rag')
export class ConversationsController {
  constructor(private readonly service: ConversationService) {}

  @Post('questions')
  @HttpCode(HttpStatus.OK)
  @Permissions(Permission.INTERROGER)
  @ApiOperation({ summary: 'Poser une question et recevoir la réponse complète (JSON, pratique pour tester)' })
  @ApiResponse({ status: HttpStatus.OK, type: MessageDto })
  @ApiResponse({ status: HttpStatus.SERVICE_UNAVAILABLE, description: 'Modèle de langage ou recherche indisponible' })
  async poser(@Body() dto: PoserQuestionDto, @Perimetre() perimetre: PerimetreAppelant): Promise<MessageDto> {
    const contexte = await this.service.preparer(perimetre, dto.question, dto.conversation_id);
    const message = await this.service.repondre(contexte, perimetre, dto.question);
    if (message.statut === StatutMessage.ERREUR) {
      throw new ServiceUnavailableException(message.erreur ?? 'Service indisponible');
    }
    return message;
  }

  /**
   * Même chose, en FLUX (Server-Sent Events). Le client envoie un POST avec l'en-tête
   * `Authorization` (pas d'EventSource, qui ne sait pas en envoyer) et lit les événements :
   *   debut  { conversation_id, message_id }
   *   etape  { etape: 'recherche' | 'redaction' }
   *   jeton  { texte }                       ← morceaux de la réponse, à afficher au fil de l'eau
   *   fin    { message }                     ← réponse VALIDÉE et citations : elle REMPLACE le texte reçu
   *   erreur { message, message_id }
   */
  @Post('questions/flux')
  @Permissions(Permission.INTERROGER)
  @ApiProduces('text/event-stream')
  @ApiOperation({ summary: 'Poser une question et recevoir la réponse en flux (SSE), pour l’application mobile' })
  async poserEnFlux(
    @Body() dto: PoserQuestionDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @Res() res: Response,
  ): Promise<void> {
    // Vérifications AVANT d'ouvrir le flux : leurs erreurs (404…) restent des réponses normales
    const contexte = await this.service.preparer(perimetre, dto.question, dto.conversation_id);

    res.status(HttpStatus.OK);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    // L'utilisateur ferme l'application ou perd le réseau : la génération est arrêtée
    const controleur = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controleur.abort();
    });

    const envoyer = (evenement: EvenementFlux) => {
      if (res.writableEnded || controleur.signal.aborted) return;
      res.write(`event: ${evenement.type}\ndata: ${JSON.stringify(evenement.donnees)}\n\n`);
      // Le middleware de compression garde les données en mémoire : on force l'envoi
      (res as Response & { flush?: () => void }).flush?.();
    };

    try {
      await this.service.repondre(contexte, perimetre, dto.question, envoyer, controleur.signal);
    } finally {
      if (!res.writableEnded) res.end();
    }
  }

  @Get('conversations')
  @Permissions(Permission.CONSULTER_HISTORIQUE)
  @ApiOperation({ summary: 'Mes conversations, de la plus récente à la plus ancienne' })
  @ApiResponse({ status: HttpStatus.OK, type: PaginatedConversationsDto })
  async lister(
    @Query() query: QueryConversationsDto,
    @CurrentUser('id') utilisateurId: string,
  ): Promise<PaginatedConversationsDto> {
    return this.service.listerConversations(utilisateurId, query.page || 1, query.limit || 10);
  }

  @Get('conversations/:id')
  @Permissions(Permission.CONSULTER_HISTORIQUE)
  @ApiOperation({ summary: 'Une conversation et ses messages (citations marquées non disponibles si le droit a été retiré)' })
  @ApiResponse({ status: HttpStatus.OK, type: ConversationDetailDto })
  async trouver(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') utilisateurId: string,
  ): Promise<ConversationDetailDto> {
    return this.service.trouverConversation(id, utilisateurId);
  }

  @Patch('conversations/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(Permission.CONSULTER_HISTORIQUE)
  @ApiOperation({ summary: 'Renommer une conversation' })
  async renommer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RenommerConversationDto,
    @CurrentUser('id') utilisateurId: string,
  ): Promise<void> {
    await this.service.renommer(id, utilisateurId, dto.titre);
  }

  @Delete('conversations/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Permissions(Permission.CONSULTER_HISTORIQUE)
  @ApiOperation({ summary: 'Supprimer une conversation de mon historique' })
  async supprimer(@Param('id', ParseUUIDPipe) id: string, @CurrentUser('id') utilisateurId: string): Promise<void> {
    await this.service.supprimer(id, utilisateurId);
  }
}
