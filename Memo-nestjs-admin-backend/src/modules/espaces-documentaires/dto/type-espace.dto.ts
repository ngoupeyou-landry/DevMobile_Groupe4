import { IsString, IsNotEmpty, IsOptional, MaxLength, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateTypeEspaceDto {
  @ApiProperty({ description: 'Nom du type d’espace (ex: Classe, Cycle, RH)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  nom: string;

  @ApiPropertyOptional({ description: 'Icône associée' })
  @IsString()
  @IsOptional()
  icone?: string;

  @ApiPropertyOptional({ description: 'Code couleur hexadécimal (ex: #3b82f6)' })
  @IsString()
  @IsOptional()
  couleur?: string;

  @ApiPropertyOptional({ description: 'ID de l’école si spécifique' })
  @IsUUID()
  @IsOptional()
  ecole_id?: string;
}

export class TypeEspaceResponseDto {
  @ApiProperty()
  id: string;

  @ApiPropertyOptional()
  ecole_id: string | null;

  @ApiProperty()
  nom: string;

  @ApiPropertyOptional()
  icone: string | null;

  @ApiPropertyOptional()
  couleur: string | null;
}

