import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';

/**
 * Formulaire de création (README Écoles, 6.1) : email, école de rattachement, rôle (avec
 * l'espace s'il en a un variable) et éventuellement les permissions à retirer.
 */
export class CreateUtilisateurDto {
  @ApiProperty({ example: 'jean.dupont@ecole.cm' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({ allow_display_name: false, require_tld: false }, { message: 'Adresse email invalide.' })
  @MaxLength(255)
  email: string;

  @ApiProperty({ example: 'Dupont' })
  @IsString()
  @IsNotEmpty({ message: 'Le nom est obligatoire.' })
  @MaxLength(255)
  nom: string;

  @ApiPropertyOptional({ example: 'Jean' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  prenom?: string | null;

  @ApiProperty({ description: 'École de rattachement' })
  @IsUUID('all')
  ecole_id: string;

  @ApiProperty({ description: 'Rôle attribué dès la création' })
  @IsUUID('all')
  role_id: string;

  @ApiPropertyOptional({ description: 'Espace choisi si le rôle a une entrée variable' })
  @IsOptional()
  @IsUUID('all')
  espace_variable_id?: string | null;

  @ApiPropertyOptional({ type: [String], description: 'Permissions du rôle retirées à ce compte' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  permissions_exclues?: string[];

  @ApiPropertyOptional({
    description: 'Confirme la création malgré une adresse hors du domaine Google de l’école',
  })
  @IsOptional()
  @IsBoolean()
  confirmer_hors_domaine?: boolean;

  @ApiPropertyOptional({
    description:
      'Mot de passe (12 caractères minimum), uniquement pour un compte administrateur créé par un administrateur de plateforme',
  })
  @IsOptional()
  @IsString()
  @MinLength(12, { message: 'Le mot de passe doit contenir au moins 12 caractères.' })
  @MaxLength(128)
  mot_de_passe?: string;
}
