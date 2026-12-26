import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

export class RechercheDto {
  @ApiProperty({ example: 'Quand ont lieu les épreuves de mathématiques ?' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3, { message: 'La question doit contenir au moins 3 caractères.' })
  @MaxLength(1000, { message: 'La question ne peut pas dépasser 1 000 caractères.' })
  question: string;

  @ApiPropertyOptional({ description: 'Nombre de passages renvoyés (8 par défaut)', minimum: 1, maximum: 20 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  limite?: number;

  // Filtres facultatifs : ils ne font que RÉDUIRE les espaces accessibles, jamais les élargir

  @ApiPropertyOptional({ type: [String], description: 'Limiter à ces espaces (parmi ceux accessibles)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  espace_ids?: string[];

  @ApiPropertyOptional({ type: [String], description: 'Documents portant au moins une de ces étiquettes' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  tags?: string[];

  @ApiPropertyOptional({ description: 'Auteur du document (recherche partielle)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  auteur?: string;

  @ApiPropertyOptional({ description: 'Date du document, à partir de (AAAA-MM-JJ)' })
  @IsOptional()
  @IsDateString()
  date_min?: string;

  @ApiPropertyOptional({ description: 'Date du document, jusqu’à (AAAA-MM-JJ)' })
  @IsOptional()
  @IsDateString()
  date_max?: string;
}

export class ZoneDto {
  @ApiProperty() x: number;
  @ApiProperty() y: number;
  @ApiProperty() largeur: number;
  @ApiProperty() hauteur: number;
}

export class PassageTrouveDto {
  @ApiProperty() id: string;
  @ApiProperty() document_id: string;
  @ApiProperty() version_id: string;
  @ApiProperty() espace_id: string;
  @ApiProperty() titre_document: string;
  @ApiPropertyOptional() numero_version: number | null;
  @ApiPropertyOptional() page: number | null;
  @ApiPropertyOptional({ type: ZoneDto, description: 'Zone sur la page, en proportions (0 à 1)' })
  zone: ZoneDto | null;
  @ApiProperty() extrait: string;
  @ApiPropertyOptional({ description: 'Similarité par le sens (0 à 1)' }) similarite: number | null;
  @ApiProperty({ enum: ['sens', 'mots', 'sens_et_mots'] }) trouve_par: string;
}

export class ResultatRechercheDto {
  @ApiProperty({ enum: ['ok', 'aucun_espace', 'preuve_insuffisante'] }) statut: string;
  @ApiProperty({ description: 'Message à afficher quand aucun passage n’est renvoyé' }) message: string | null;
  @ApiProperty({ type: [PassageTrouveDto] }) passages: PassageTrouveDto[];
  @ApiProperty({ description: 'Reranker utilisé : aucun, gemini, echec (ordre RRF gardé) ou coupe' })
  reranker: string;
  @ApiProperty() duree_ms: number;
}
