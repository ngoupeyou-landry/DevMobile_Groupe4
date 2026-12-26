import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class EtatQuotaDto {
  @ApiProperty({ example: '2026-12', description: 'Mois en cours (fuseau de la plateforme)' }) periode: string;
  @ApiProperty({ description: 'Administrateur : ni limité, ni compté' }) exempte: boolean;
  @ApiProperty({ description: 'Aucun quota défini pour l’école' }) illimite: boolean;
  @ApiPropertyOptional({ enum: ['alerte', 'blocage'] }) mode: string | null;
  @ApiPropertyOptional() seuil_alerte_pct: number | null;
  @ApiProperty() questions_utilisees: number;
  @ApiPropertyOptional({ description: 'Part mensuelle de la personne' }) part: number | null;
  @ApiPropertyOptional() restantes: number | null;
  @ApiProperty({ example: '2027-01-01', description: 'Date de remise à zéro' }) reinitialisation: string;
}
