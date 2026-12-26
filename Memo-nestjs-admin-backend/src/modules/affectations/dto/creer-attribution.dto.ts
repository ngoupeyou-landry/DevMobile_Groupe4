import { ArrayUnique, IsArray, IsOptional, IsString, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreerAttributionDto {
  @ApiProperty({ description: 'Personne qui reçoit le rôle' })
  @IsUUID('all')
  utilisateur_id: string;

  @ApiProperty({ description: 'Rôle attribué' })
  @IsUUID('all')
  role_id: string;

  @ApiPropertyOptional({ description: 'Espace choisi pour l’entrée variable du rôle' })
  @IsOptional()
  @IsUUID('all')
  espace_variable_id?: string | null;

  @ApiPropertyOptional({
    type: [String],
    description: 'Permissions du rôle retirées pour cette personne uniquement',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  permissions_exclues?: string[];
}
