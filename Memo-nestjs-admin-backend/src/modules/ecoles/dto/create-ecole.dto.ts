import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsEnum,
  IsArray,
  IsInt,
  Min,
  Max,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatutEcole, ModeDepassement } from '../entities/ecole.entity';

export class CreateEcoleDto {
  @ApiProperty({ description: 'Nom officiel de l’école', example: 'Lycée Bilingue de Douala' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nom: string;

  @ApiPropertyOptional({
    description: 'Domaine Google Workspace associé',
    example: 'lyceebilinguedouala.cm',
  })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  domaine_google?: string | null;

  @ApiPropertyOptional({
    description: 'Statut initial de l’école',
    enum: StatutEcole,
    default: StatutEcole.ACTIVE,
  })
  @IsOptional()
  @IsEnum(StatutEcole)
  statut?: StatutEcole;

  @ApiPropertyOptional({ description: 'Région géographique', example: 'Littoral' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  region?: string | null;

  @ApiPropertyOptional({ description: 'Ville d’implantation', example: 'Douala' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  ville?: string | null;

  @ApiPropertyOptional({
    description: 'Description synthétique de l’établissement',
    example: 'Établissement d’enseignement secondaire réputé pour sa filière bilingue.',
  })
  @IsOptional()
  @IsString()
  description?: string | null;

  @ApiPropertyOptional({
    description: 'URL ou chemin de l’emblème / logo',
    example: 'https://example.com/logos/lbd.png',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  logo_url?: string | null;

  @ApiPropertyOptional({
    description: 'Emails ou identifiants des responsables d’école',
    type: [String],
    example: ['proviseur@lbd.cm'],
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  responsables?: string[] | null;

  @ApiPropertyOptional({
    description: 'Quota maximal de questions par mois (null = illimité)',
    example: 10000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quota_questions_mois?: number | null;

  @ApiPropertyOptional({
    description: 'Pourcentage du quota déclenchant l’alerte',
    default: 80,
    example: 80,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  seuil_alerte_pct?: number;

  @ApiPropertyOptional({
    description: 'Comportement en cas de dépassement du quota',
    enum: ModeDepassement,
    default: ModeDepassement.ALERTE,
  })
  @IsOptional()
  @IsEnum(ModeDepassement)
  mode_depassement?: ModeDepassement;
}

