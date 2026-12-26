import { PartialType } from '@nestjs/swagger';
import { CreateEspaceDto } from './create-espace.dto';
import { IsOptional, IsEnum } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { StatutEspace } from '../entities/espace.entity';

export class UpdateEspaceDto extends PartialType(CreateEspaceDto) {
  @ApiPropertyOptional({ enum: StatutEspace, description: 'Statut de l’espace' })
  @IsEnum(StatutEspace)
  @IsOptional()
  statut?: StatutEspace;
}

