import { IsDateString, IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../shared/dto/pagination.dto';
import { CategorieAudit, ResultatAudit } from '../entities/entree-audit.entity';

export class QueryAuditDto extends PaginationDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID('all') ecole_id?: string;
  @ApiPropertyOptional({ enum: CategorieAudit }) @IsOptional() @IsEnum(CategorieAudit) categorie?: CategorieAudit;
  @ApiPropertyOptional({ enum: ResultatAudit }) @IsOptional() @IsEnum(ResultatAudit) resultat?: ResultatAudit;
  @ApiPropertyOptional() @IsOptional() @IsUUID('all') auteur_id?: string;
  @ApiPropertyOptional({ description: 'Identifiant de l’objet visé (utilisateur, document…)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  cible_id?: string;
  @ApiPropertyOptional({ description: 'Texte cherché dans l’action et les détails' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  recherche?: string;
  @ApiPropertyOptional({ description: 'AAAA-MM-JJ' }) @IsOptional() @IsDateString() date_min?: string;
  @ApiPropertyOptional({ description: 'AAAA-MM-JJ (inclus)' }) @IsOptional() @IsDateString() date_max?: string;
}

export class AuteurAuditDto {
  @ApiProperty() id: string;
  @ApiPropertyOptional() nom_complet: string | null;
  @ApiPropertyOptional() email: string | null;
}

export class EntreeAuditDto {
  @ApiProperty() id: string;
  @ApiProperty() cree_a: Date;
  @ApiProperty() action: string;
  @ApiProperty({ description: 'Libellé lisible de l’action' }) libelle: string;
  @ApiProperty({ enum: CategorieAudit }) categorie: string;
  @ApiProperty({ enum: ResultatAudit }) resultat: string;
  @ApiPropertyOptional({ type: AuteurAuditDto, description: 'null : action du système' }) auteur: AuteurAuditDto | null;
  @ApiPropertyOptional() ecole_id: string | null;
  @ApiPropertyOptional() cible_type: string | null;
  @ApiPropertyOptional() cible_id: string | null;
  @ApiProperty() details: Record<string, unknown>;
}

export class PaginatedAuditDto {
  @ApiProperty({ type: [EntreeAuditDto] }) data: EntreeAuditDto[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty() totalPages: number;
}

export class VerificationAuditDto {
  @ApiProperty({ description: 'Vrai si aucune entrée n’a été altérée' }) valide: boolean;
  @ApiProperty() nb_entrees: number;
  @ApiPropertyOptional({ description: 'Première entrée dont la chaîne est rompue' }) premiere_rupture: string | null;
  @ApiProperty() verifie_a: Date;
}
