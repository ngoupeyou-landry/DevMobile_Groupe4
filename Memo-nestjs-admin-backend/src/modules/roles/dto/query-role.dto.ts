import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { PaginationDto } from '../../../shared/dto/pagination.dto';
import { StatutRole } from '../entities/role.entity';

export class QueryRoleDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Recherche sur le nom ou la description' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  recherche?: string;

  @ApiPropertyOptional({ description: 'Filtrer par école' })
  @IsOptional()
  @IsUUID('all')
  ecole_id?: string;

  @ApiPropertyOptional({ enum: StatutRole })
  @IsOptional()
  @IsEnum(StatutRole)
  statut?: StatutRole;

  @ApiPropertyOptional({ description: 'Inclure les rôles d’administration système', default: true })
  @IsOptional()
  @Transform(({ value }) => value !== 'false' && value !== false)
  inclure_systeme?: boolean = true;
}

export class UpdateStatutRoleDto {
  @ApiPropertyOptional({ enum: StatutRole })
  @IsEnum(StatutRole, { message: 'Statut invalide : « actif » ou « archive » attendu.' })
  statut: StatutRole;
}
