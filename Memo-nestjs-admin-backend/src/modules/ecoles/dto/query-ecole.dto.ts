import { IsOptional, IsString, IsEnum } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../shared/dto/pagination.dto';
import { StatutEcole } from '../entities/ecole.entity';

export class QueryEcoleDto extends PaginationDto {
  @ApiPropertyOptional({
    description: 'Terme de recherche libre sur le nom, la description ou la ville',
    example: 'Douala',
  })
  @IsOptional()
  @IsString()
  recherche?: string;

  @ApiPropertyOptional({
    description: 'Filtrer par statut',
    enum: StatutEcole,
    example: StatutEcole.ACTIVE,
  })
  @IsOptional()
  @IsEnum(StatutEcole)
  statut?: StatutEcole;

  @ApiPropertyOptional({
    description: 'Filtrer par région',
    example: 'Littoral',
  })
  @IsOptional()
  @IsString()
  region?: string;

  @ApiPropertyOptional({
    description: 'Filtrer par ville',
    example: 'Douala',
  })
  @IsOptional()
  @IsString()
  ville?: string;
}

