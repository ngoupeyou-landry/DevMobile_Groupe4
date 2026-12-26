import { ApiProperty } from '@nestjs/swagger';

export class StatistiquesEcolesDto {
  @ApiProperty({ example: 12, description: 'Total d’écoles enregistrées' })
  total: number;

  @ApiProperty({ example: 10, description: 'Nombre d’écoles actives' })
  actives: number;

  @ApiProperty({ example: 1, description: 'Nombre d’écoles suspendues' })
  suspendues: number;

  @ApiProperty({ example: 1, description: 'Nombre d’écoles désactivées' })
  desactivees: number;

  @ApiProperty({ example: '+2 ce mois-ci' })
  tendance_total_mois: string;

  @ApiProperty({ example: '+3 ce mois-ci' })
  tendance_actives_mois: string;

  @ApiProperty({ example: '-1 ce mois-ci' })
  tendance_suspendues_mois: string;

  @ApiProperty({ example: '0 ce mois-ci' })
  tendance_desactivees_mois: string;
}

