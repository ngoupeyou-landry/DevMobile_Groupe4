import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseBoolPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AffectationsService } from '../affectations.service';
import { AccesService } from '../services/acces.service';
import { CreerAttributionDto } from '../dto/creer-attribution.dto';
import { AttributionResponseDto, EspaceAccessibleDto } from '../dto/attribution-response.dto';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission } from '../../../shared/enums/permission.enum';
import { Perimetre } from '../../../shared/decorators/perimetre.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

/**
 * Affecter un rôle relève de `gerer_utilisateurs` : on agit sur une personne
 * (question 1 du document d'interaction).
 */
@ApiTags('affectations')
@ApiBearerAuth()
@Permissions(Permission.GERER_UTILISATEURS)
@Controller('affectations')
export class AffectationsController {
  constructor(
    private readonly affectationsService: AffectationsService,
    private readonly accesService: AccesService,
  ) {}

  @Get('moi/espaces-accessibles')
  @Permissions()
  @ApiOperation({ summary: 'Espaces que l’utilisateur connecté peut interroger (filtre du RAG)' })
  @ApiResponse({ status: HttpStatus.OK, type: [EspaceAccessibleDto] })
  async mesEspaces(@CurrentUser('id') utilisateurId: string): Promise<EspaceAccessibleDto[]> {
    return this.accesService.mesEspacesAccessibles(utilisateurId);
  }

  @Get('utilisateurs/:utilisateurId')
  @ApiOperation({ summary: 'Rôles attribués à une personne et affectations qui en découlent' })
  @ApiParam({ name: 'utilisateurId', type: String })
  @ApiQuery({ name: 'inclure_revoquees', required: false, type: Boolean })
  @ApiResponse({ status: HttpStatus.OK, type: [AttributionResponseDto] })
  async listerAttributions(
    @Param('utilisateurId', ParseUUIDPipe) utilisateurId: string,
    @Perimetre() perimetre: PerimetreAppelant,
    @Query('inclure_revoquees', new ParseBoolPipe({ optional: true })) inclureRevoquees?: boolean,
  ): Promise<AttributionResponseDto[]> {
    return this.affectationsService.listerAttributions(utilisateurId, perimetre, inclureRevoquees ?? false);
  }

  @Get('utilisateurs/:utilisateurId/espaces-accessibles')
  @ApiOperation({ summary: 'Espaces qu’une personne peut interroger (directs et hérités)' })
  @ApiParam({ name: 'utilisateurId', type: String })
  @ApiResponse({ status: HttpStatus.OK, type: [EspaceAccessibleDto] })
  async espacesAccessibles(
    @Param('utilisateurId', ParseUUIDPipe) utilisateurId: string,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<EspaceAccessibleDto[]> {
    return this.accesService.espacesAccessiblesDetail(utilisateurId, perimetre);
  }

  @Post('attributions')
  @ApiOperation({ summary: 'Attribuer un rôle à une personne (matérialise ses affectations)' })
  @ApiResponse({ status: HttpStatus.CREATED, type: AttributionResponseDto })
  @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Rôle déjà attribué' })
  async attribuer(
    @Body() dto: CreerAttributionDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<AttributionResponseDto> {
    return this.affectationsService.attribuer(
      {
        utilisateurId: dto.utilisateur_id,
        roleId: dto.role_id,
        espaceVariableId: dto.espace_variable_id ?? null,
        permissionsExclues: dto.permissions_exclues ?? [],
        auteurId: auteurId ?? null,
      },
      perimetre,
    );
  }

  @Delete('attributions/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Retirer un rôle : l’attribution et ses affectations sont révoquées' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Attribution révoquée' })
  async revoquer(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<void> {
    return this.affectationsService.revoquer(id, perimetre, auteurId);
  }
}
