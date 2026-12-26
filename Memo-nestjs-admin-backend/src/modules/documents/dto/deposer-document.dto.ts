import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { StatutPublication } from '../entities/statuts-document.enum';

/**
 * Les champs d'un envoi « multipart/form-data » arrivent sous forme de texte :
 * les étiquettes acceptent une liste JSON (`["a","b"]`) ou du texte séparé par des virgules.
 */
export function versListeEtiquettes(valeur: unknown): string[] | undefined {
  if (valeur === undefined || valeur === null || valeur === '') return undefined;
  let liste: unknown = valeur;
  if (typeof valeur === 'string') {
    const texte = valeur.trim();
    if (texte.startsWith('[')) {
      try {
        liste = JSON.parse(texte);
      } catch {
        liste = texte.split(',');
      }
    } else {
      liste = texte.split(',');
    }
  }
  if (!Array.isArray(liste)) return undefined;
  return [...new Set(liste.map((t) => String(t).trim()).filter((t) => t.length > 0))];
}

/** Métadonnées modifiables d'un document (cahier des charges 4.1). */
export class MetadonneesDocumentDto {
  @ApiPropertyOptional({ description: 'Titre (par défaut : nom du fichier)' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  titre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  auteur?: string;

  @ApiPropertyOptional({ description: 'Date du document (AAAA-MM-JJ)' })
  @IsOptional()
  @IsDateString({}, { message: 'Date du document invalide (format AAAA-MM-JJ attendu).' })
  date_document?: string;

  @ApiPropertyOptional({ type: [String], description: 'Liste JSON ou texte séparé par des virgules' })
  @IsOptional()
  @Transform(({ value }) => versListeEtiquettes(value))
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  tags?: string[];
}

/** Dépôt d'un nouveau document (le fichier est envoyé dans le champ `fichier`). */
export class DeposerDocumentDto extends MetadonneesDocumentDto {
  @ApiProperty({ description: 'Espace dans lequel le document est déposé' })
  @IsUUID('all')
  espace_id: string;

  @ApiPropertyOptional({ enum: StatutPublication, default: StatutPublication.PUBLIE })
  @IsOptional()
  @IsEnum(StatutPublication)
  statut_publication?: StatutPublication;
}

export class NouvelleVersionDto {
  @ApiPropertyOptional({ description: 'Ce qui change dans cette version' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  commentaire?: string;
}

export class ChangerPublicationDto {
  @ApiProperty({ enum: StatutPublication })
  @IsEnum(StatutPublication, { message: 'Statut invalide : brouillon, publie ou archive.' })
  statut_publication: StatutPublication;
}

export class DeplacerDocumentDto {
  @ApiProperty({ description: 'Nouvel espace, dans la même école' })
  @IsUUID('all')
  espace_id: string;
}

/** Les métadonnées sont toutes facultatives à la modification (un titre vide est refusé par le service). */
export class ModifierDocumentDto extends MetadonneesDocumentDto {}
