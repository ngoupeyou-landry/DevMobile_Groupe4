import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatutEcole, ModeDepassement } from '../entities/ecole.entity';

export class EcoleResponseDto {
  @ApiProperty({ example: '3fa85f64-5717-4562-b3fc-2c963f66afa6' })
  id: string;

  @ApiProperty({ example: 'Lycée Bilingue de Douala' })
  nom: string;

  @ApiPropertyOptional({ example: 'lyceebilinguedouala.cm' })
  domaine_google: string | null;

  @ApiProperty({ enum: StatutEcole, example: StatutEcole.ACTIVE })
  statut: StatutEcole;

  @ApiPropertyOptional({ example: 'Littoral' })
  region: string | null;

  @ApiPropertyOptional({ example: 'Douala' })
  ville: string | null;

  @ApiPropertyOptional({
    example: 'Établissement secondaire réputé pour la qualité de son enseignement bilingue.',
  })
  description: string | null;

  @ApiPropertyOptional({ example: 'https://example.com/logo.png' })
  logo_url: string | null;

  @ApiPropertyOptional({ type: [String], example: ['contact@lbd.cm'] })
  responsables: string[] | null;

  @ApiPropertyOptional({ example: 10000 })
  quota_questions_mois: number | null;

  @ApiProperty({ example: 80 })
  seuil_alerte_pct: number;

  @ApiProperty({ enum: ModeDepassement, example: ModeDepassement.ALERTE })
  mode_depassement: ModeDepassement;

  @ApiProperty({ example: 245, description: 'Nombre d’utilisateurs rattachés' })
  nb_utilisateurs: number;

  @ApiProperty({ example: 178, description: 'Nombre de documents accessibles' })
  nb_documents: number;

  @ApiProperty()
  cree_a: Date;

  @ApiProperty()
  mis_a_jour_a: Date;
}

export class PaginatedEcolesResponseDto {
  @ApiProperty({ type: [EcoleResponseDto] })
  data: EcoleResponseDto[];

  @ApiProperty({ example: 12 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 9 })
  limit: number;

  @ApiProperty({ example: 2 })
  totalPages: number;
}

