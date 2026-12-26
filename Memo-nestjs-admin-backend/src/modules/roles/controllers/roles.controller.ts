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
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { RolesService } from '../roles.service';
import { CreateRoleDto } from '../dto/create-role.dto';
import { UpdateRoleDto } from '../dto/update-role.dto';
import { QueryRoleDto, UpdateStatutRoleDto } from '../dto/query-role.dto';
import { PaginatedRolesResponseDto, RoleResponseDto } from '../dto/role-response.dto';
import { Permissions } from '../../../shared/decorators/permissions.decorator';
import { Permission } from '../../../shared/enums/permission.enum';
import { Perimetre } from '../../../shared/decorators/perimetre.decorator';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

@ApiTags('roles')
@ApiBearerAuth()
@Permissions(Permission.GERER_ROLES)
@Controller('roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Get()
  @ApiOperation({ summary: 'Lister les rôles des écoles de l’appelant (et les rôles système)' })
  @ApiResponse({ status: HttpStatus.OK, type: PaginatedRolesResponseDto })
  async lister(
    @Query() query: QueryRoleDto,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<PaginatedRolesResponseDto> {
    return this.rolesService.lister(query, perimetre);
  }

  @Get('assignables')
  @Permissions(Permission.GERER_UTILISATEURS)
  @ApiOperation({ summary: 'Rôles que l’appelant peut attribuer dans une école' })
  @ApiQuery({ name: 'ecole_id', required: true, type: String })
  @ApiResponse({ status: HttpStatus.OK, type: [RoleResponseDto] })
  async listerAssignables(
    @Query('ecole_id', ParseUUIDPipe) ecoleId: string,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<RoleResponseDto[]> {
    return this.rolesService.listerAssignables(ecoleId, perimetre);
  }

  @Get(':id')
  @Permissions()
  @ApiOperation({ summary: 'Détail d’un rôle et de ses entrées' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: HttpStatus.OK, type: RoleResponseDto })
  @ApiResponse({ status: HttpStatus.NOT_FOUND, description: 'Rôle introuvable' })
  async trouverParId(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
  ): Promise<RoleResponseDto> {
    return this.rolesService.trouverParId(id, perimetre);
  }

  @Post()
  @ApiOperation({ summary: 'Créer un rôle dans une école' })
  @ApiResponse({ status: HttpStatus.CREATED, type: RoleResponseDto })
  @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Nom déjà utilisé dans l’école' })
  async creer(
    @Body() dto: CreateRoleDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<RoleResponseDto> {
    return this.rolesService.creer(dto, perimetre, auteurId);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Modifier un rôle (les affectations sont recalculées)' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: HttpStatus.OK, type: RoleResponseDto })
  @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Entrée encore utilisée par des affectations' })
  async modifier(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<RoleResponseDto> {
    return this.rolesService.modifier(id, dto, perimetre, auteurId);
  }

  @Patch(':id/statut')
  @ApiOperation({ summary: 'Archiver ou restaurer un rôle' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: HttpStatus.OK, type: RoleResponseDto })
  async changerStatut(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStatutRoleDto,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<RoleResponseDto> {
    return this.rolesService.changerStatut(id, dto.statut, perimetre, auteurId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un rôle qui n’est plus attribué' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Rôle supprimé' })
  @ApiResponse({ status: HttpStatus.CONFLICT, description: 'Rôle encore attribué' })
  async supprimer(
    @Param('id', ParseUUIDPipe) id: string,
    @Perimetre() perimetre: PerimetreAppelant,
    @CurrentUser('id') auteurId?: string,
  ): Promise<void> {
    return this.rolesService.supprimer(id, perimetre, auteurId);
  }
}
