import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { CodeSystemeRole, StatutRole } from '../entities/role.entity';
import { ModeEspace, StatutEntree } from '../entities/role-entree.entity';
import { PorteePermission } from '../../../shared/enums/permission.enum';

export class PermissionResponseDto {
  @ApiProperty() code: string;
  @ApiProperty() libelle: string;
  @ApiPropertyOptional() description: string | null;
  @ApiProperty({ enum: PorteePermission }) portee: PorteePermission;
  @ApiProperty() ordre: number;
}

export class EntreeRoleResponseDto {
  @ApiProperty() id: string;
  @ApiProperty({ enum: ModeEspace }) mode_espace: ModeEspace;
  @ApiPropertyOptional() espace_id: string | null;
  @ApiPropertyOptional() espace_nom: string | null;
  @ApiPropertyOptional({ description: 'Statut de l’espace visé (actif / inactif)' })
  espace_statut: string | null;
  @ApiProperty({ enum: StatutEntree }) statut: StatutEntree;
  @ApiProperty({ type: [String] }) permissions: string[];
}

export class RoleResponseDto {
  @ApiProperty() id: string;
  @ApiPropertyOptional() ecole_id: string | null;
  @ApiPropertyOptional({ enum: CodeSystemeRole }) code_systeme: CodeSystemeRole | null;
  @ApiProperty({ description: 'Rôle prédéfini par le système' }) systeme: boolean;
  @ApiProperty({ description: 'Le contenu du rôle peut-il être modifié ?' }) modifiable: boolean;
  @ApiProperty() nom: string;
  @ApiPropertyOptional() description: string | null;
  @ApiProperty({ enum: StatutRole }) statut: StatutRole;
  @ApiProperty({ type: [EntreeRoleResponseDto] }) entrees: EntreeRoleResponseDto[];
  @ApiProperty({ description: 'Le rôle contient une entrée à espace variable' }) a_espace_variable: boolean;
  @ApiProperty({ description: 'Attributions actives ou suspendues de ce rôle' }) nb_attributions: number;
  @ApiProperty() cree_a: Date;
  @ApiProperty() mis_a_jour_a: Date;
}

export class PaginatedRolesResponseDto {
  @ApiProperty({ type: [RoleResponseDto] }) data: RoleResponseDto[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty() totalPages: number;
}
