import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsUUID,
  MaxLength,
  IsIn,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateEspaceDto {
  @ApiProperty({ description: 'ID de l’école de rattachement' })
  @IsUUID()
  @IsNotEmpty()
  ecole_id: string;

  @ApiPropertyOptional({ description: 'ID de l’espace parent (vide pour un espace racine)' })
  @IsUUID()
  @IsOptional()
  parent_id?: string | null;

  @ApiPropertyOptional({ description: 'ID du type d’espace (ex: Groupe, Classe, etc.)' })
  @IsUUID()
  @IsOptional()
  type_id?: string | null;

  @ApiProperty({ description: 'Nom de l’espace documentaire' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nom: string;

  @ApiPropertyOptional({ description: 'Description détaillée de l’espace' })
  @IsString()
  @IsOptional()
  description?: string | null;

  @ApiPropertyOptional({
    description: 'Niveau de confidentialité',
    enum: ['public', 'interne', 'restreint'],
    default: 'interne',
  })
  @IsIn(['public', 'interne', 'restreint'])
  @IsOptional()
  confidentialite?: string;
}

