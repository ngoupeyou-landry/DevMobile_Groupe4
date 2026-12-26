import { ApiProperty } from '@nestjs/swagger';

export class StatistiquesEspacesDto {
  @ApiProperty({ description: 'Nombre total d’espaces documentaires' })
  total: number;

  @ApiProperty({ description: 'Nombre d’espaces principaux (racines/sans parent ou de 1er niveau)' })
  espaces_principaux: number;

  @ApiProperty({ description: 'Nombre de sous-espaces' })
  sous_espaces: number;

  @ApiProperty({ description: 'Nombre total de documents dans les espaces' })
  documents: number;

  @ApiProperty({ description: 'Nombre d’écoles liées à au moins un espace' })
  ecoles_liees: number;
}

