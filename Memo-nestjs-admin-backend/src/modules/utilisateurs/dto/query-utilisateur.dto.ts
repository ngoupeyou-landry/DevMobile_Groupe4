import { IsEmail, IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { PaginationDto } from '../../../shared/dto/pagination.dto';
import { StatutUtilisateur } from '../entities/utilisateur.entity';

export class QueryUtilisateurDto extends PaginationDto {
  @ApiPropertyOptional({ description: 'Recherche sur le nom, le prénom ou l’email' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  recherche?: string;

  @ApiPropertyOptional({ description: 'Filtrer par école de rattachement' })
  @IsOptional()
  @IsUUID('all')
  ecole_id?: string;

  @ApiPropertyOptional({ enum: StatutUtilisateur })
  @IsOptional()
  @IsEnum(StatutUtilisateur)
  statut?: StatutUtilisateur;

  @ApiPropertyOptional({ enum: ['nom', 'email', 'cree_a', 'statut'] })
  @IsOptional()
  @IsIn(['nom', 'email', 'cree_a', 'statut'])
  tri?: 'nom' | 'email' | 'cree_a' | 'statut';

  @ApiPropertyOptional({ enum: ['asc', 'desc'] })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  ordre?: 'asc' | 'desc';
}

export class RechercheEmailDto {
  @ApiProperty({ description: 'Adresse email complète' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({ require_tld: false }, { message: 'Saisissez une adresse email complète.' })
  email: string;
}
