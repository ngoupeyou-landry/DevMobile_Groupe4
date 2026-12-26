import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  HttpStatus,
  HttpCode,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { EspacesDocumentairesService } from '../espaces-documentaires.service';
import { CreateEspaceDto } from '../dto/create-espace.dto';
import { UpdateEspaceDto } from '../dto/update-espace.dto';
import { DeplacerEspaceDto } from '../dto/deplacer-espace.dto';
import { QueryEspaceDto } from '../dto/query-espace.dto';
import {
  EspaceResponseDto,
  PaginatedEspacesResponseDto,
} from '../dto/espace-response.dto';
import { StatistiquesEspacesDto } from '../dto/statistiques-espaces.dto';
import { CreateTypeEspaceDto, TypeEspaceResponseDto } from '../dto/type-espace.dto';
import { StatutEspace } from '../entities/espace.entity';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission } from '../../../shared/enums/permission.enum';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Perimetre } from '../../../shared/decorators/perimetre.decorator';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

/**
 * Lecture : tout administrateur voit les espaces des écoles où il a au moins une permission
 * d'administration (lecture seule sans `gerer_espaces`).
 * Écriture : `gerer_espaces` dans l'école de l'espace.
 */
@ApiTags('espaces-documentaires')
@ApiBearerAuth()
@Controller('espaces-documentaires')
export class EspacesDocumentairesController {
  constructor(private readonly service: EspacesDocumentairesService) {}

  @Get('statistiques')
  @ApiOperation({ summary: 'Obtenir les statistiques globales des espaces documentaires' })
  @ApiQuery({ name: 'ecole_id', required: false, type: String })
  @ApiResponse({ status: HttpStatus.OK, type: StatistiquesEspacesDto })
  async obtenirStatistiques(
    @Perimetre() perimetre: PerimetreAppelant,
    @Query('ecole_id') ecoleId?: string,
  ): Promise<StatistiquesEspacesDto> {
    return this.service.trouverStatistiques(ecoleId || undefined, perimetre);
  }

  @Get('types')
  @ApiOperation({ summary: 'Lister les types d’espaces disponibles' })
  @ApiQuery({ name: 'ecole_id', required: false, type: String })
  @ApiResponse({ status: HttpStatus.OK, type: [TypeEspaceResponseDto] })
  async listerTypes(@Query('ecole_id') ecoleId?: string): Promise<TypeEspaceResponseDto[]> {
    return this.service.listerTypes(ecoleId || undefined);
  }

  @Post('types')
  @Permissions(Permission.GERER_ESPACES)
  @ApiOperation({ summary: 'Créer un nouveau type d’espace dans le catalogue' })
  @ApiResponse({ status: HttpStatus.CREATED, type: TypeEspaceResponseDto })
  async creerType(
    @Body() dto: CreateTypeEspaceDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<TypeEspaceResponseDto> {
    return this.service.creerType(dto, perimetre);
  }

  @Get('arbre')
  @ApiOperation({ summary: 'Obtenir l’arborescence complète des espaces (format Weave/Tree)' })
  @ApiQuery({ name: 'ecole_id', required: false, type: String })
  @ApiResponse({ status: HttpStatus.OK, type: [EspaceResponseDto] })
  async obtenirArbre(
    @Perimetre() perimetre: PerimetreAppelant,
    @Query('ecole_id') ecoleId?: string,
  ): Promise<EspaceResponseDto[]> {
    return this.service.trouverArbre(ecoleId || undefined, perimetre);
  }

  @Get()
  @ApiOperation({ summary: 'Lister les espaces documentaires avec recherche et filtres' })
  @ApiResponse({ status: HttpStatus.OK, type: PaginatedEspacesResponseDto })
  async lister(
    @Query() query: QueryEspaceDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<PaginatedEspacesResponseDto> {
    return this.service.lister(query, perimetre);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtenir les détails complets d’un espace documentaire' })
  @ApiParam({ name: 'id', type: String, description: 'ID de l’espace' })
  @ApiResponse({ status: HttpStatus.OK, type: EspaceResponseDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Espace introuvable' })
  async trouverParId(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<EspaceResponseDto> {
    return this.service.trouverParId(id, perimetre);
  }

  @Get(':id/ancetres')
  @ApiOperation({ summary: 'Obtenir la lignée d’ancêtres d’un espace' })
  @ApiParam({ name: 'id', type: String, description: 'ID de l’espace' })
  @ApiResponse({ status: HttpStatus.OK, type: [EspaceResponseDto] })
  async obtenirAncetres(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<EspaceResponseDto[]> {
    return this.service.trouverAncetres([id], perimetre);
  }

  @Post()
  @Permissions(Permission.GERER_ESPACES)
  @ApiOperation({ summary: 'Créer un nouvel espace documentaire' })
  @ApiResponse({ status: HttpStatus.CREATED, type: EspaceResponseDto })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Règles d’arborescence violées' })
  async creer(
    @Body() dto: CreateEspaceDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<EspaceResponseDto> {
    return this.service.creer(dto, auteurId, perimetre);
  }

  @Put(':id')
  @Permissions(Permission.GERER_ESPACES)
  @ApiOperation({ summary: 'Modifier les attributs d’un espace documentaire' })
  @ApiParam({ name: 'id', type: String, description: 'ID de l’espace' })
  @ApiResponse({ status: HttpStatus.OK, type: EspaceResponseDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Espace introuvable' })
  async modifier(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEspaceDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<EspaceResponseDto> {
    return this.service.modifier(id, dto, auteurId, perimetre);
  }

  @Patch(':id/deplacer')
  @Permissions(Permission.GERER_ESPACES)
  @ApiOperation({ summary: 'Déplacer un espace vers un autre parent (avec détection de cycles)' })
  @ApiParam({ name: 'id', type: String, description: 'ID de l’espace' })
  @ApiResponse({ status: HttpStatus.OK, type: EspaceResponseDto })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Cycle interdit ou règle enfreinte' })
  async deplacer(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DeplacerEspaceDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<EspaceResponseDto> {
    return this.service.deplacer(id, dto, auteurId, perimetre);
  }

  @Patch(':id/statut')
  @Permissions(Permission.GERER_ESPACES)
  @ApiOperation({ summary: 'Changer le statut actif / inactif d’un espace' })
  @ApiParam({ name: 'id', type: String, description: 'ID de l’espace' })
  @ApiResponse({ status: HttpStatus.OK, type: EspaceResponseDto })
  async changerStatut(
    @Param('id', ParseUUIDPipe) id: string,
    @Body('statut') statut: StatutEspace,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<EspaceResponseDto> {
    return this.service.changerStatut(id, statut, auteurId, perimetre);
  }

  @Delete(':id')
  @Permissions(Permission.GERER_ESPACES)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un espace documentaire vide et sans enfants' })
  @ApiParam({ name: 'id', type: String, description: 'ID de l’espace' })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Espace supprimé' })
  @ApiResponse({ status: HttpStatus.BAD_REQUEST, description: 'Espace système ou non vide' })
  async supprimer(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<void> {
    return this.service.supprimer(id, auteurId, perimetre);
  }
}
