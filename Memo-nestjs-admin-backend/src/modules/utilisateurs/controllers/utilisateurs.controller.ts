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
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { UtilisateursService } from '../utilisateurs.service';
import { CreateUtilisateurDto } from '../dto/create-utilisateur.dto';
import { UpdateStatutUtilisateurDto, UpdateUtilisateurDto } from '../dto/update-utilisateur.dto';
import { QueryUtilisateurDto, RechercheEmailDto } from '../dto/query-utilisateur.dto';
import {
  PaginatedUtilisateursResponseDto,
  ResultatRechercheEmailDto,
  StatistiquesUtilisateursDto,
  UtilisateurResponseDto,
} from '../dto/utilisateur-response.dto';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission } from '../../../shared/enums/permission.enum';
import { Perimetre } from '../../../shared/decorators/perimetre.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

@ApiTags('utilisateurs')
@ApiBearerAuth()
@Permissions(Permission.GERER_UTILISATEURS)
@Controller('utilisateurs')
export class UtilisateursController {
  constructor(private readonly service: UtilisateursService) {}

  @Get()
  @ApiOperation({ summary: 'Lister les comptes des écoles de l’appelant (filtres et pagination)' })
  @ApiResponse({ status: HttpStatus.OK, type: PaginatedUtilisateursResponseDto })
  async lister(
    @Query() query: QueryUtilisateurDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<PaginatedUtilisateursResponseDto> {
    return this.service.lister(query, perimetre);
  }

  @Get('statistiques')
  @ApiOperation({ summary: 'Nombre de comptes par statut' })
  @ApiResponse({ status: HttpStatus.OK, type: StatistiquesUtilisateursDto })
  async statistiques(@Perimetre() perimetre: PerimetreAppelant): Promise<StatistiquesUtilisateursDto> {
    return this.service.statistiques(perimetre);
  }

  @Get('recherche-email')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Retrouver un compte (même d’une autre école) par son adresse complète' })
  @ApiResponse({ status: HttpStatus.OK, type: ResultatRechercheEmailDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Aucun compte' })
  @ApiResponse({ status: HttpStatus.TOO_MANY_REQUESTS, description: 'Trop de recherches' })
  async rechercherParEmail(
    @Query() query: RechercheEmailDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<ResultatRechercheEmailDto> {
    return this.service.rechercherParEmail(query.email, perimetre);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Détail d’un compte' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: HttpStatus.OK, type: UtilisateurResponseDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Utilisateur introuvable' })
  async trouverParId(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<UtilisateurResponseDto> {
    return this.service.trouverParId(id, perimetre);
  }

  @Post()
  @ApiOperation({ summary: 'Créer un compte et lui attribuer son rôle (une seule transaction)' })
  @ApiResponse({ status: HttpStatus.CREATED, type: UtilisateurResponseDto })
  @ApiResponse({
    status: HttpStatus.CONFLICT,
    description: 'Email déjà utilisé, ou confirmation hors domaine requise (code CONFIRMATION_HORS_DOMAINE_REQUISE)',
  })
  async creer(
    @Body() dto: CreateUtilisateurDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<UtilisateurResponseDto> {
    return this.service.creer(dto, perimetre, auteurId);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Modifier le nom et le prénom d’un compte' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: HttpStatus.OK, type: UtilisateurResponseDto })
  async modifier(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUtilisateurDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<UtilisateurResponseDto> {
    return this.service.modifier(id, dto, perimetre, auteurId);
  }

  @Patch(':id/statut')
  @ApiOperation({ summary: 'Suspendre ou réactiver un compte' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: HttpStatus.OK, type: UtilisateurResponseDto })
  async changerStatut(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStatutUtilisateurDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<UtilisateurResponseDto> {
    return this.service.changerStatut(id, dto.statut, perimetre, auteurId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un compte (suppression logique, droits révoqués)' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Compte supprimé' })
  async supprimer(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<void> {
    return this.service.supprimer(id, perimetre, auteurId);
  }
}
