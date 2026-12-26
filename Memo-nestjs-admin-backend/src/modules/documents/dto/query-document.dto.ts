import { IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../shared/dto/pagination.dto';
import { StatutPublication } from '../entities/statuts-document.enum';

export const ETATS_FILTRABLES = ['en_attente', 'en_traitement', 'disponible', 'erreur'] as const;
export type EtatFiltrable = (typeof ETATS_FILTRABLES)[number];

export class QueryDocumentDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Recherche sur le titre, l’auteur, la description ou une étiquette' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  recherche?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  ecole_id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('all')
  espace_id?: string;

  @ApiPropertyOptional({ enum: ETATS_FILTRABLES, description: 'État de traitement de la dernière version' })
  @IsOptional()
  @IsIn(ETATS_FILTRABLES)
  etat?: EtatFiltrable;

  @ApiPropertyOptional({ enum: StatutPublication })
  @IsOptional()
  @IsEnum(StatutPublication)
  statut_publication?: StatutPublication;
}
