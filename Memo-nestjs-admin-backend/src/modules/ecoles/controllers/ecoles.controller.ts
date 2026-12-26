import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Param,
  Body,
  Query,
  HttpStatus,
  HttpCode,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { EcolesService } from '../ecoles.service';
import { CreateEcoleDto } from '../dto/create-ecole.dto';
import { UpdateEcoleDto } from '../dto/update-ecole.dto';
import { UpdateStatutEcoleDto } from '../dto/update-statut.dto';
import { QueryEcoleDto } from '../dto/query-ecole.dto';
import {
  EcoleResponseDto,
  PaginatedEcolesResponseDto,
} from '../dto/ecole-response.dto';
import { StatistiquesEcolesDto } from '../dto/statistiques-ecoles.dto';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission, PERMISSIONS_ADMINISTRATION } from '../../../shared/enums/permission.enum';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Perimetre } from '../../../shared/decorators/perimetre.decorator';
import { PerimetreAppelant, ecolesVisibles } from '../../../shared/acces/perimetre';

/**
 * La gestion des écoles est réservée à `gerer_ecoles` (portée plateforme).
 * Seule la liste courte `/ecoles/options` est ouverte aux autres administrateurs,
 * limitée aux écoles qu'ils administrent.
 */
@ApiTags('ecoles')
@ApiBearerAuth()
@Permissions(Permission.GERER_ECOLES)
@Controller('ecoles')
export class EcolesController {
  constructor(private readonly ecolesService: EcolesService) {}

  @Get('options')
  @Permissions()
  @ApiOperation({ summary: 'Liste courte des écoles visibles par l’appelant (filtres, formulaires)' })
  @ApiResponse({ status: HttpStatus.OK, description: 'Écoles : id, nom, statut, domaine Google' })
  async getOptions(
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<{ id: string; nom: string; statut: string; domaine_google: string | null }[]> {
    return this.ecolesService.listerOptions(ecolesVisibles(perimetre, PERMISSIONS_ADMINISTRATION));
  }

  @Get('statistiques')
  @ApiOperation({ summary: 'Obtenir les statistiques globales des écoles' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Statistiques consolidées (Total, Actives, Suspendues, Désactivées)',
    type: StatistiquesEcolesDto,
  })
  async getStatistiques(): Promise<StatistiquesEcolesDto> {
    return this.ecolesService.obtenirStatistiques();
  }

  @Get('regions')
  @ApiOperation({ summary: 'Obtenir la liste distincte des régions enregistrées' })
  @ApiResponse({ status: HttpStatus.OK, type: [String] })
  async getRegions(): Promise<string[]> {
    return this.ecolesService.obtenirRegions();
  }

  @Get('villes')
  @ApiOperation({ summary: 'Obtenir la liste distincte des villes enregistrées' })
  @ApiQuery({ name: 'region', required: false, type: String })
  @ApiResponse({ status: HttpStatus.OK, type: [String] })
  async getVilles(@Query('region') region?: string): Promise<string[]> {
    return this.ecolesService.obtenirVilles(region);
  }

  @Get()
  @ApiOperation({ summary: 'Lister les écoles avec filtres et pagination' })
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'Liste paginée des écoles',
    type: PaginatedEcolesResponseDto,
  })
  async getEcoles(@Query() query: QueryEcoleDto): Promise<PaginatedEcolesResponseDto> {
    return this.ecolesService.listerEcoles(query);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtenir les détails complets d’une école par son identifiant' })
  @ApiParam({ name: 'id', description: 'Identifiant UUID de l’école' })
  @ApiResponse({ status: HttpStatus.OK, type: EcoleResponseDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'École non trouvée' })
  async getEcoleById(@Param('id') id: string): Promise<EcoleResponseDto> {
    const ecole = await this.ecolesService.trouverParId(id);
    if (!ecole) {
      throw new NotFoundException(`L'école avec l'ID ${id} n'a pas été trouvée.`);
    }
    return ecole;
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Créer une nouvelle école' })
  @ApiResponse({ status: HttpStatus.CREATED, type: EcoleResponseDto })
  @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Domaine Google déjà utilisé' })
  async creerEcole(
    @Body() dto: CreateEcoleDto,
    @CurrentUser() user?: { id?: string },
  ): Promise<EcoleResponseDto> {
    return this.ecolesService.creer(dto, user?.id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Mettre à jour les informations d’une école' })
  @ApiParam({ name: 'id', description: 'Identifiant UUID de l’école' })
  @ApiResponse({ status: HttpStatus.OK, type: EcoleResponseDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'École non trouvée' })
  @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Domaine Google déjà utilisé' })
  async updateEcole(
    @Param('id') id: string,
    @Body() dto: UpdateEcoleDto,
    @CurrentUser() user?: { id?: string },
  ): Promise<EcoleResponseDto> {
    return this.ecolesService.mettreAJour(id, dto, user?.id);
  }

  @Patch(':id/statut')
  @ApiOperation({
    summary: 'Changer le statut d’une école (active, suspendue, desactivee)',
    description: 'Ne supprime jamais définitivement l’école afin de préserver l’historique et les données.',
  })
  @ApiParam({ name: 'id', description: 'Identifiant UUID de l’école' })
  @ApiResponse({ status: HttpStatus.OK, type: EcoleResponseDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'École non trouvée' })
  async changerStatut(
    @Param('id') id: string,
    @Body() dto: UpdateStatutEcoleDto,
    @CurrentUser() user?: { id?: string },
  ): Promise<EcoleResponseDto> {
    return this.ecolesService.changerStatut(id, dto, user?.id);
  }
}

