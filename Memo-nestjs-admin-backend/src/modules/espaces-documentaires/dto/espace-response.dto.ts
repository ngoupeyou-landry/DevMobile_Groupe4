import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatutEspace } from '../entities/espace.entity';

export class EspaceResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  ecole_id: string;

  @ApiPropertyOptional()
  ecole_nom?: string;

  @ApiPropertyOptional()
  parent_id: string | null;

  @ApiPropertyOptional()
  parent_nom?: string | null;

  @ApiPropertyOptional()
  type_id: string | null;

  @ApiPropertyOptional()
  type_nom?: string | null;

  @ApiPropertyOptional()
  type_couleur?: string | null;

  @ApiPropertyOptional()
  type_icone?: string | null;

  @ApiPropertyOptional()
  role_systeme: string | null;

  @ApiProperty()
  nom: string;

  @ApiPropertyOptional()
  description: string | null;

  @ApiProperty({ enum: StatutEspace })
  statut: StatutEspace;

  @ApiProperty()
  confidentialite: string;

  @ApiProperty()
  ordre: number;

  @ApiProperty()
  nb_sous_espaces: number;

  @ApiProperty()
  nb_documents: number;

  @ApiProperty()
  taille_documents_octets: number;

  @ApiPropertyOptional({ type: () => [EspaceResponseDto] })
  enfants?: EspaceResponseDto[];

  @ApiProperty()
  cree_a: Date;

  @ApiProperty()
  mis_a_jour_a: Date;
}

export class PaginatedEspacesResponseDto {
  @ApiProperty({ type: [EspaceResponseDto] })
  data: EspaceResponseDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  limit: number;

  @ApiProperty()
  totalPages: number;
}

