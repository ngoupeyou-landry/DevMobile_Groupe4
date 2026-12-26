import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SignalementsService } from './signalements.service';
import {
  CreerSignalementDto,
  MonSignalementDto,
  PaginatedMesSignalementsDto,
  PaginatedSignalementsDto,
  QueryMesSignalementsDto,
  QuerySignalementsDto,
  SignalementDetailDto,
  StatistiquesSignalementsDto,
  TraiterSignalementDto,
} from './dto/signalement.dto';
import { Permissions } from '../../shared/decorators/permissions.decorator';
import { CurrentUser } from '../../shared/decorators/current-user.decorator';
import { Perimetre } from '../../shared/decorators/perimetre.decorator';
import { PerimetreAppelant } from '../../shared/acces/perimetre';

/**
 * Signalements.
 * - Mobile : signaler une réponse reçue, suivre ses signalements.
 * - Portail : liste, détail et traitement, réservés aux administrateurs (vérifié par le service).
 */
@ApiTags('signalements')
@ApiBearerAuth()
@Controller('signalements')
export class SignalementsController {
  constructor(private readonly service: SignalementsService) {}

  // ----- Application mobile -----

  @Post()
  @Permissions()
  @ApiOperation({ summary: 'Signaler une réponse fausse ou inadaptée (une fois par réponse)' })
  @ApiResponse({ status: HttpStatus.CREATED, type: MonSignalementDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Réponse introuvable (ou d’une autre personne)' })
  @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Réponse déjà signalée' })
  creer(@Body() dto: CreerSignalementDto, @Perimetre() perimetre: PerimetreAppelant): Promise<MonSignalementDto> {
    return this.service.creer(perimetre, dto);
  }

  @Get('moi')
  @Permissions()
  @ApiOperation({ summary: 'Mes signalements et leur statut' })
  @ApiResponse({ status: HttpStatus.OK, type: PaginatedMesSignalementsDto })
  mesSignalements(
    @Query() query: QueryMesSignalementsDto,
    @CurrentUser('id') utilisateurId: string,
  ): Promise<PaginatedMesSignalementsDto> {
    return this.service.mesSignalements(utilisateurId, query.page || 1, query.limit || 20);
  }

  // ----- Portail (administrateurs) -----

  @Get()
  @Permissions()
  @ApiOperation({ summary: 'Signalements des écoles supervisées, du plus récent au plus ancien' })
  @ApiResponse({ status: HttpStatus.OK, type: PaginatedSignalementsDto })
  @ApiResponse({ status: HttpStatus.FORBIDDEN, description: 'Réservé aux administrateurs' })
  lister(@Query() query: QuerySignalementsDto, @Perimetre() perimetre: PerimetreAppelant): Promise<PaginatedSignalementsDto> {
    return this.service.lister(query, perimetre);
  }

  @Get('statistiques')
  @Permissions()
  @ApiOperation({ summary: 'Nombre de signalements par statut' })
  @ApiResponse({ status: HttpStatus.OK, type: StatistiquesSignalementsDto })
  statistiques(@Perimetre() perimetre: PerimetreAppelant): Promise<StatistiquesSignalementsDto> {
    return this.service.statistiques(perimetre);
  }

  @Get(':id')
  @Permissions()
  @ApiOperation({ summary: 'Détail : question, réponse, sources lues par l’IA et leur état actuel' })
  @ApiResponse({ status: HttpStatus.OK, type: SignalementDetailDto })
  trouver(@Param('id', ParseUUIDPipe) id: string, @Perimetre() perimetre: PerimetreAppelant): Promise<SignalementDetailDto> {
    return this.service.trouver(id, perimetre);
  }

  @Patch(':id')
  @Permissions()
  @ApiOperation({ summary: 'Changer le statut d’un signalement (en cours, traité, rejeté) et ajouter une note' })
  @ApiResponse({ status: HttpStatus.OK, type: SignalementDetailDto })
  traiter(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: TraiterSignalementDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<SignalementDetailDto> {
    return this.service.traiter(id, dto, perimetre);
  }
}
