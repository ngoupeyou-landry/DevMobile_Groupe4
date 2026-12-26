import {
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ModeEspace } from '../entities/role-entree.entity';

/** Une entrée de rôle saisie dans le portail : un espace fixe ou variable, et des permissions. */
export class EntreeRoleDto {
  @ApiProperty({ enum: [ModeEspace.FIXE, ModeEspace.VARIABLE] })
  @IsIn([ModeEspace.FIXE, ModeEspace.VARIABLE], {
    message: 'Le mode d’espace doit être « fixe » ou « variable ».',
  })
  mode_espace: ModeEspace.FIXE | ModeEspace.VARIABLE;

  @ApiPropertyOptional({ description: 'Obligatoire pour une entrée fixe' })
  @ValidateIf((o: EntreeRoleDto) => o.mode_espace === ModeEspace.FIXE)
  @IsUUID('all', { message: 'Un espace doit être choisi pour une entrée fixe.' })
  espace_id?: string | null;

  @ApiProperty({ type: [String], example: ['interroger', 'consulter_historique'] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Chaque entrée doit contenir au moins une permission.' })
  @ArrayUnique()
  @IsString({ each: true })
  permissions: string[];
}

export class CreateRoleDto {
  @ApiProperty({ description: 'École propriétaire du rôle' })
  @IsUUID('all')
  ecole_id: string;

  @ApiProperty({ example: 'Personnel' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nom: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string | null;

  @ApiProperty({ type: [EntreeRoleDto] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Un rôle doit contenir au moins une entrée.' })
  @ValidateNested({ each: true })
  @Type(() => EntreeRoleDto)
  entrees: EntreeRoleDto[];
}
