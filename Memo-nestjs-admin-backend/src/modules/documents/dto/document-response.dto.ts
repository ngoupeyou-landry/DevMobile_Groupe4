import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  EtapeTraitement,
  EtatAffiche,
  StatutPublication,
  StatutTraitement,
} from '../entities/statuts-document.enum';

export class VersionResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() numero: number;
  @ApiProperty() nom_fichier: string;
  @ApiProperty() type_mime: string;
  @ApiProperty() taille_octets: number;
  @ApiProperty() empreinte_sha256: string;
  @ApiPropertyOptional() commentaire: string | null;
  @ApiProperty({ enum: StatutTraitement }) statut_traitement: StatutTraitement;
  @ApiPropertyOptional({ enum: EtapeTraitement }) etape: EtapeTraitement | null;
  @ApiProperty({ description: 'en_attente, ocr, segmentation, indexation, disponible ou erreur' })
  etat: EtatAffiche;
  @ApiProperty() tentatives: number;
  @ApiPropertyOptional() derniere_erreur: string | null;
  @ApiProperty({ description: 'Version dont les passages sont interrogeables' }) active: boolean;
  @ApiProperty() cree_a: Date;
  @ApiPropertyOptional() traite_a: Date | null;
}

export class ReferenceDto {
  @ApiProperty() id: string;
  @ApiProperty() nom: string;
}

export class DocumentResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() titre: string;
  @ApiPropertyOptional() description: string | null;
  @ApiPropertyOptional() auteur: string | null;
  @ApiPropertyOptional() date_document: string | null;
  @ApiProperty({ type: [String] }) tags: string[];
  @ApiProperty({ type: ReferenceDto }) espace: ReferenceDto;
  @ApiProperty({ type: ReferenceDto }) ecole: ReferenceDto;
  @ApiProperty({ enum: StatutPublication }) statut_publication: StatutPublication;
  @ApiPropertyOptional({ type: VersionResponseDto }) version_courante: VersionResponseDto | null;
  @ApiPropertyOptional() version_active_numero: number | null;
  @ApiProperty() nb_versions: number;
  @ApiProperty({ description: 'L’appelant peut-il modifier ce document (alimenter sur son espace) ?' })
  peut_modifier: boolean;
  @ApiPropertyOptional({ type: [VersionResponseDto], description: 'Uniquement dans le détail' })
  versions?: VersionResponseDto[];
  @ApiProperty() cree_a: Date;
  @ApiProperty() mis_a_jour_a: Date;
}

export class PaginatedDocumentsResponseDto {
  @ApiProperty({ type: [DocumentResponseDto] }) data: DocumentResponseDto[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty() totalPages: number;
}

export class StatistiquesDocumentsDto {
  @ApiProperty() total: number;
  @ApiProperty() disponibles: number;
  @ApiProperty({ description: 'En attente ou en cours de traitement' }) en_traitement: number;
  @ApiProperty() en_erreur: number;
  @ApiProperty() taille_totale_octets: number;
}

export class UrlSigneeDto {
  @ApiProperty() url: string;
  @ApiProperty({ description: 'Durée de validité en secondes' }) expire_dans: number;
  @ApiProperty() nom_fichier: string;
}
