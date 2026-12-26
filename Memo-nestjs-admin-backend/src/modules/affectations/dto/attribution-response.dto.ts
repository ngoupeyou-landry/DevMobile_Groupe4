import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatutAffectation } from '../entities/attribution.entity';

export class AffectationLigneDto {
  @ApiProperty() id: string;
  @ApiPropertyOptional() espace_id: string | null;
  @ApiPropertyOptional() espace_nom: string | null;
  @ApiProperty() permission_code: string;
  @ApiProperty({ enum: StatutAffectation }) statut: StatutAffectation;
}

export class EspaceResumeDto {
  @ApiProperty() id: string;
  @ApiProperty() nom: string;
}

export class AttributionResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() utilisateur_id: string;
  @ApiPropertyOptional() role_id: string | null;
  @ApiProperty() role_nom: string;
  @ApiPropertyOptional() role_code_systeme: string | null;
  @ApiPropertyOptional() ecole_id: string | null;
  @ApiPropertyOptional() ecole_nom: string | null;
  @ApiPropertyOptional({ type: EspaceResumeDto }) espace_variable: EspaceResumeDto | null;
  @ApiProperty({ type: [String] }) permissions_exclues: string[];
  @ApiProperty({ enum: StatutAffectation }) statut: StatutAffectation;
  @ApiProperty({ type: [AffectationLigneDto] }) affectations: AffectationLigneDto[];
  @ApiProperty() cree_a: Date;
}

export class EspaceAccessibleDto {
  @ApiProperty() id: string;
  @ApiProperty() nom: string;
  @ApiProperty() ecole_id: string;
  @ApiPropertyOptional() ecole_nom: string | null;
  @ApiPropertyOptional() parent_id: string | null;
  @ApiPropertyOptional() role_systeme: string | null;
  @ApiProperty({ description: 'Accès direct (affectation) ou hérité (espace parent, école administrée)' })
  origine: 'directe' | 'heritee';
}
