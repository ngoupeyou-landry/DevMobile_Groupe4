import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { PaginationDto } from '../../../shared/dto/pagination.dto';

export class PoserQuestionDto {
  @ApiProperty({ example: 'Quand ont lieu les épreuves de mathématiques ?' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3, { message: 'La question doit contenir au moins 3 caractères.' })
  @MaxLength(1000, { message: 'La question ne peut pas dépasser 1 000 caractères.' })
  question: string;

  @ApiPropertyOptional({ description: 'Conversation à poursuivre ; absente : une nouvelle conversation est créée' })
  @IsOptional()
  @IsUUID('all')
  conversation_id?: string;
}

export class RenommerConversationDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  titre: string;
}

export class QueryConversationsDto extends PaginationDto {}

export class CitationDto {
  @ApiProperty({ description: 'Numéro affiché dans la réponse : [1], [2]…' }) numero: number;
  @ApiProperty() passage_id: string;
  @ApiProperty() document_id: string;
  @ApiProperty() version_id: string;
  @ApiProperty() espace_id: string;
  @ApiProperty() titre_document: string;
  @ApiPropertyOptional() numero_version: number | null;
  @ApiPropertyOptional() page: number | null;
  @ApiPropertyOptional({ description: 'Zone sur la page (proportions 0 à 1)' })
  zone: { x: number; y: number; largeur: number; hauteur: number } | null;
  @ApiPropertyOptional({ description: 'Extrait ; null si la source n’est plus disponible' }) extrait: string | null;
  @ApiProperty() trouve_par: string;
  @ApiProperty({ description: 'Faux si la source n’est plus accessible (« source non disponible »)' })
  disponible: boolean;
}

export class DocumentRequisDto {
  @ApiProperty() document_id: string;
  @ApiProperty() version_id: string;
}

export class MessageDto {
  @ApiProperty() id: string;
  @ApiProperty() conversation_id: string;
  @ApiProperty() question: string;
  @ApiPropertyOptional() reponse: string | null;
  @ApiProperty({ enum: ['en_cours', 'termine', 'interrompu', 'sans_preuve', 'refuse_quota', 'erreur'] })
  statut: string;
  @ApiProperty({ description: 'Réponse coupée en route : texte conservé mais incomplet' }) incomplet: boolean;
  @ApiPropertyOptional() modele: string | null;
  @ApiProperty({ type: [CitationDto] }) citations: CitationDto[];
  @ApiPropertyOptional() erreur: string | null;
  @ApiPropertyOptional({ description: 'Message lié au quota (seuil approché, quota dépassé en mode alerte)' })
  avertissement: string | null;
  @ApiProperty({
    type: [DocumentRequisDto],
    description: 'Hors ligne : la réponse n’est « disponible » que si TOUS ces documents (et versions) sont sur l’appareil',
  })
  documents_requis: DocumentRequisDto[];
  @ApiPropertyOptional({ description: 'Identifiant donné par l’application (question posée hors ligne)' })
  id_client: string | null;
  @ApiPropertyOptional() duree_ms: number | null;
  @ApiProperty() cree_a: Date;
  @ApiPropertyOptional() termine_a: Date | null;
}

export class ConversationResumeDto {
  @ApiProperty() id: string;
  @ApiProperty() titre: string;
  @ApiProperty() nb_messages: number;
  @ApiPropertyOptional() derniere_question: string | null;
  @ApiProperty() cree_a: Date;
  @ApiProperty() mis_a_jour_a: Date;
}

export class PaginatedConversationsDto {
  @ApiProperty({ type: [ConversationResumeDto] }) data: ConversationResumeDto[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty() totalPages: number;
}

export class ConversationDetailDto {
  @ApiProperty() id: string;
  @ApiProperty() titre: string;
  @ApiProperty() cree_a: Date;
  @ApiProperty() mis_a_jour_a: Date;
  @ApiProperty({ type: [MessageDto] }) messages: MessageDto[];
}
