import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MessageDto } from './conversation.dto';
import { ZoneDto } from './recherche.dto';

export class QuerySyncConversationsDto {
  @ApiPropertyOptional({ description: 'Curseur de la synchronisation précédente ; absent : tout l’historique' })
  @IsOptional()
  @IsISO8601()
  curseur?: string;
}

export class QuestionEnFileDto {
  @ApiProperty({ description: 'Identifiant choisi par l’application (UUID) : un renvoi n’est jamais traité deux fois' })
  @IsUUID('all')
  id_client: string;

  @ApiProperty({ example: 'Quand ont lieu les épreuves de mathématiques ?' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(3, { message: 'La question doit contenir au moins 3 caractères.' })
  @MaxLength(1000, { message: 'La question ne peut pas dépasser 1 000 caractères.' })
  question: string;

  @ApiPropertyOptional({
    description:
      'Conversation existante, OU identifiant (UUID) choisi par l’application pour une conversation commencée hors ligne',
  })
  @IsOptional()
  @IsUUID('all')
  conversation_id?: string;

  @ApiPropertyOptional({ description: 'Date de saisie sur l’appareil (ordre de traitement)' })
  @IsOptional()
  @IsISO8601()
  pose_a?: string;
}

export class EnvoyerFileDto {
  @ApiProperty({ type: [QuestionEnFileDto], description: '5 questions au plus par appel' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => QuestionEnFileDto)
  questions: QuestionEnFileDto[];
}

// -----------------------------------------------------------------------------
// Réponses
// -----------------------------------------------------------------------------

export class ConversationSyncDto {
  @ApiProperty() id: string;
  @ApiProperty() titre: string;
  @ApiProperty() cree_a: Date;
  @ApiProperty() mis_a_jour_a: Date;
  @ApiProperty({ description: 'Vrai : effacer cette conversation de l’appareil' }) supprimee: boolean;
}

export class SynchronisationConversationsDto {
  @ApiProperty({ description: 'À renvoyer à la prochaine synchronisation' }) curseur: string;
  @ApiProperty({ description: 'Vrai : rappeler tout de suite avec le nouveau curseur' }) encore: boolean;
  @ApiProperty({ type: [ConversationSyncDto] }) conversations: ConversationSyncDto[];
  @ApiProperty({ type: [MessageDto], description: 'Messages nouveaux ou modifiés (à fusionner par id)' })
  messages: MessageDto[];
}

export class ResultatFileDto {
  @ApiProperty() id_client: string;
  @ApiProperty({
    enum: ['traitee', 'deja_traitee', 'a_reessayer', 'rejetee'],
    description:
      'traitee / deja_traitee : retirer de la file (voir message.statut, dont refuse_quota) ; ' +
      'a_reessayer : garder en file ; rejetee : prévenir la personne et retirer de la file',
  })
  statut_traitement: string;
  @ApiPropertyOptional({ type: MessageDto }) message: MessageDto | null;
  @ApiPropertyOptional() erreur: string | null;
}

export class ResultatsFileDto {
  @ApiProperty({ type: [ResultatFileDto] }) resultats: ResultatFileDto[];
}

export class PassageHorsLigneDto {
  @ApiProperty() id: string;
  @ApiPropertyOptional() page: number | null;
  @ApiProperty({ description: 'Ordre dans le document' }) position: number;
  @ApiPropertyOptional({ type: ZoneDto }) zone: unknown;
  @ApiProperty() contenu: string;
  @ApiPropertyOptional() langue: string | null;
}

export class PassagesHorsLigneDto {
  @ApiProperty() document_id: string;
  @ApiProperty() version_id: string;
  @ApiProperty({ type: [PassageHorsLigneDto] }) passages: PassageHorsLigneDto[];
}
