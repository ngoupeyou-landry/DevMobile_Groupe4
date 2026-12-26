import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsISO8601,
  IsOptional,
  IsUUID,
  ValidateNested,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Un document déjà présent sur l'appareil. */
export class DocumentLocalDto {
  @ApiProperty() @IsUUID('all') document_id: string;
  @ApiProperty({ description: 'Version présente sur l’appareil' }) @IsUUID('all') version_id: string;
}

export class SynchroniserDocumentsDto {
  @ApiProperty({ type: [String], description: 'Espaces choisis pour le hors ligne' })
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  espace_ids: string[];

  @ApiPropertyOptional({ type: [DocumentLocalDto], description: 'Inventaire de l’appareil (vide au premier téléchargement)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => DocumentLocalDto)
  documents_locaux?: DocumentLocalDto[];

  @ApiPropertyOptional({ description: 'Curseur renvoyé par la synchronisation précédente' })
  @IsOptional()
  @IsISO8601()
  curseur?: string;
}

export class DemanderTelechargementsDto {
  @ApiProperty({ type: [String], description: 'Versions à télécharger (20 au plus par appel)' })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsUUID('all', { each: true })
  version_ids: string[];
}

// -----------------------------------------------------------------------------
// Réponses
// -----------------------------------------------------------------------------

export class EspaceHorsLigneDto {
  @ApiProperty() id: string;
  @ApiProperty() nom: string;
  @ApiProperty() ecole_id: string;
  @ApiPropertyOptional() ecole_nom: string | null;
  @ApiPropertyOptional() parent_id: string | null;
  @ApiProperty({ enum: ['directe', 'heritee'] }) origine: 'directe' | 'heritee';
  @ApiProperty({ description: 'Documents consultables hors ligne' }) nb_documents: number;
  @ApiProperty({ description: 'Taille totale à télécharger, en octets' }) taille_octets: number;
}

export class DocumentHorsLigneDto {
  @ApiProperty() document_id: string;
  @ApiProperty({ description: 'Version à garder sur l’appareil (celle qui sert aux réponses)' }) version_id: string;
  @ApiProperty() numero_version: number;
  @ApiProperty() espace_id: string;
  @ApiProperty() titre: string;
  @ApiPropertyOptional() description: string | null;
  @ApiPropertyOptional() auteur: string | null;
  @ApiPropertyOptional() date_document: string | null;
  @ApiProperty({ type: [String] }) tags: string[];
  @ApiProperty() nom_fichier: string;
  @ApiProperty() type_mime: string;
  @ApiProperty() taille_octets: number;
  @ApiProperty({ description: 'Pour vérifier le fichier téléchargé' }) empreinte_sha256: string;
  @ApiProperty() mis_a_jour_a: Date;
  @ApiPropertyOptional({ enum: ['nouveau', 'nouvelle_version'] }) raison?: 'nouveau' | 'nouvelle_version';
}

export class DocumentASupprimerDto {
  @ApiProperty() document_id: string;
  @ApiProperty({
    enum: ['acces_retire', 'supprime', 'depublie', 'espace_non_selectionne', 'indisponible'],
    description: 'Pourquoi l’appareil doit effacer ce document',
  })
  raison: 'acces_retire' | 'supprime' | 'depublie' | 'espace_non_selectionne' | 'indisponible';
}

export class SynchronisationDocumentsDto {
  @ApiProperty({ description: 'À renvoyer à la prochaine synchronisation' }) curseur: string;
  @ApiProperty({ type: [String], description: 'Espaces demandés ET accessibles' }) espaces_synchronises: string[];
  @ApiProperty({ type: [String], description: 'Espaces demandés mais plus accessibles : à retirer du choix' })
  espaces_retires: string[];
  @ApiProperty({ type: [DocumentHorsLigneDto], description: 'Fichiers à télécharger (absents ou d’une autre version)' })
  a_telecharger: DocumentHorsLigneDto[];
  @ApiProperty({ type: [DocumentHorsLigneDto], description: 'Même fichier, métadonnées modifiées depuis le curseur' })
  a_mettre_a_jour: DocumentHorsLigneDto[];
  @ApiProperty({ type: [DocumentASupprimerDto], description: 'À effacer de l’appareil' })
  a_supprimer: DocumentASupprimerDto[];
  @ApiProperty() taille_a_telecharger: number;
}

export class TelechargementDto {
  @ApiProperty() version_id: string;
  @ApiPropertyOptional({ description: 'URL signée, valable `expire_dans` secondes' }) url: string | null;
  @ApiPropertyOptional() expire_dans: number | null;
  @ApiPropertyOptional({ enum: ['introuvable', 'acces_retire', 'supprime', 'depublie'] }) refus: string | null;
}
