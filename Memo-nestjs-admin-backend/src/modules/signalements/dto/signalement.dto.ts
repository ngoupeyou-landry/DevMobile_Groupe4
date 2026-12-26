import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PaginationDto } from '../../../shared/dto/pagination.dto';
import { MotifSignalement, StatutSignalement } from '../entities/signalement.entity';

const nettoyer = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value);

// -----------------------------------------------------------------------------
// Entrées
// -----------------------------------------------------------------------------

export class CreerSignalementDto {
  @ApiProperty({ description: 'Message (réponse) signalé' })
  @IsUUID('all')
  message_id: string;

  @ApiProperty({ enum: MotifSignalement })
  @IsEnum(MotifSignalement, { message: 'Motif de signalement inconnu.' })
  motif: MotifSignalement;

  @ApiPropertyOptional({ description: 'Précisions de la personne (1 000 caractères au plus)' })
  @IsOptional()
  @Transform(nettoyer)
  @IsString()
  @MaxLength(1000)
  commentaire?: string;
}

export class TraiterSignalementDto {
  @ApiProperty({ enum: StatutSignalement })
  @IsEnum(StatutSignalement)
  statut: StatutSignalement;

  @ApiPropertyOptional({ description: 'Note interne : ce qui a été fait (document remplacé, dépublié…)' })
  @IsOptional()
  @Transform(nettoyer)
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class QuerySignalementsDto extends PaginationDto {
  @ApiPropertyOptional({ enum: StatutSignalement }) @IsOptional() @IsEnum(StatutSignalement) statut?: StatutSignalement;
  @ApiPropertyOptional({ enum: MotifSignalement }) @IsOptional() @IsEnum(MotifSignalement) motif?: MotifSignalement;
  @ApiPropertyOptional() @IsOptional() @IsUUID('all') ecole_id?: string;
  @ApiPropertyOptional({ description: 'Texte cherché dans la question' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  recherche?: string;
}

export class QueryMesSignalementsDto extends PaginationDto {}

// -----------------------------------------------------------------------------
// Réponses
// -----------------------------------------------------------------------------

export class PersonneDto {
  @ApiProperty() id: string;
  @ApiPropertyOptional() nom_complet: string | null;
  @ApiPropertyOptional() email: string | null;
}

/** Vue de la personne qui a signalé (mobile) : sans note interne. */
export class MonSignalementDto {
  @ApiProperty() id: string;
  @ApiProperty() message_id: string;
  @ApiProperty() conversation_id: string;
  @ApiProperty({ enum: MotifSignalement }) motif: string;
  @ApiPropertyOptional() commentaire: string | null;
  @ApiProperty({ enum: StatutSignalement }) statut: string;
  @ApiProperty() cree_a: Date;
  @ApiPropertyOptional() traite_a: Date | null;
}

export class PaginatedMesSignalementsDto {
  @ApiProperty({ type: [MonSignalementDto] }) data: MonSignalementDto[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty() totalPages: number;
}

export class SignalementResumeDto {
  @ApiProperty() id: string;
  @ApiProperty() ecole_id: string;
  @ApiProperty({ enum: MotifSignalement }) motif: string;
  @ApiProperty({ enum: StatutSignalement }) statut: string;
  @ApiProperty({ description: 'Question posée (tronquée)' }) question: string;
  @ApiPropertyOptional() commentaire: string | null;
  @ApiProperty({ type: PersonneDto }) auteur: PersonneDto;
  @ApiProperty() nb_sources: number;
  @ApiProperty() cree_a: Date;
  @ApiPropertyOptional() traite_a: Date | null;
}

export class PaginatedSignalementsDto {
  @ApiProperty({ type: [SignalementResumeDto] }) data: SignalementResumeDto[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty() totalPages: number;
}

export class SourceSignalementDto {
  @ApiProperty() numero: number;
  @ApiProperty() passage_id: string;
  @ApiProperty() document_id: string;
  @ApiProperty() version_id: string;
  @ApiProperty() titre_document: string;
  @ApiPropertyOptional() numero_version: number | null;
  @ApiPropertyOptional() page: number | null;
  @ApiProperty() extrait: string;
  @ApiProperty({ description: 'Cité dans la réponse (sinon seulement transmis au modèle)' }) citee: boolean;
  @ApiProperty({
    enum: ['disponible', 'supprime', 'depublie', 'introuvable'],
    description: 'État ACTUEL du document (il a pu changer depuis la réponse)',
  })
  etat_actuel: string;
}

export class SignalementDetailDto extends SignalementResumeDto {
  @ApiProperty() message_id: string;
  @ApiProperty() conversation_id: string;
  @ApiProperty({ description: 'Question complète' }) question_complete: string;
  @ApiPropertyOptional({ description: 'Question réécrite pour la recherche (question de suite)' })
  question_recherche: string | null;
  @ApiPropertyOptional() reponse: string | null;
  @ApiProperty() statut_reponse: string;
  @ApiPropertyOptional() modele: string | null;
  @ApiProperty() repondu_a: Date;
  @ApiProperty({ type: [SourceSignalementDto] }) sources: SourceSignalementDto[];
  @ApiPropertyOptional() note_traitement: string | null;
  @ApiPropertyOptional({ type: PersonneDto }) traite_par: PersonneDto | null;
}

export class StatistiquesSignalementsDto {
  @ApiProperty() total: number;
  @ApiProperty() nouveau: number;
  @ApiProperty() en_cours: number;
  @ApiProperty() traite: number;
  @ApiProperty() rejete: number;
}
