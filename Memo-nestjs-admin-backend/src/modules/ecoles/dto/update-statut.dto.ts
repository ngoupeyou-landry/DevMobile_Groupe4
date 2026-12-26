import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatutEcole } from '../entities/ecole.entity';

export class UpdateStatutEcoleDto {
  @ApiProperty({
    description: 'Nouveau statut de l’école (active, suspendue, desactivee)',
    enum: StatutEcole,
    example: StatutEcole.SUSPENDUE,
  })
  @IsEnum(StatutEcole)
  @IsNotEmpty()
  statut: StatutEcole;

  @ApiPropertyOptional({
    description: 'Motif éventuel du changement de statut pour traçabilité',
    example: 'Maintenance planifiée ou quota dépassé',
  })
  @IsOptional()
  @IsString()
  motif?: string;
}

