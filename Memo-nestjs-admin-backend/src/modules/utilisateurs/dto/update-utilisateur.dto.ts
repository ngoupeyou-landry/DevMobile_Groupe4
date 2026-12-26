import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatutUtilisateur } from '../entities/utilisateur.entity';

/**
 * Seuls le nom et le prénom sont modifiables. L'email est lié au compte Google et l'école de
 * rattachement ne change jamais (question 4 du document d'interaction).
 */
export class UpdateUtilisateurDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty({ message: 'Le nom ne peut pas être vide.' })
  @MaxLength(255)
  nom?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  prenom?: string | null;
}

export class UpdateStatutUtilisateurDto {
  @ApiProperty({ enum: [StatutUtilisateur.SUSPENDU, StatutUtilisateur.ACTIF] })
  @IsIn([StatutUtilisateur.SUSPENDU, StatutUtilisateur.ACTIF], {
    message: 'Statut invalide : « suspendu » ou « actif » attendu.',
  })
  statut: StatutUtilisateur.SUSPENDU | StatutUtilisateur.ACTIF;
}
