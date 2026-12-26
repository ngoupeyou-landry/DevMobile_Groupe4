import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { StatutUtilisateur } from '../entities/utilisateur.entity';

export class EcoleResumeDto {
  @ApiProperty() id: string;
  @ApiProperty() nom: string;
}

export class RoleResumeDto {
  @ApiProperty() attribution_id: string;
  @ApiProperty() nom: string;
  @ApiPropertyOptional() code_systeme: string | null;
  @ApiProperty() statut: string;
}

/** Jamais de mot de passe haché ni de `google_sub` dans les réponses. */
export class UtilisateurResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() email: string;
  @ApiProperty() nom: string;
  @ApiPropertyOptional() prenom: string | null;
  @ApiProperty({ type: EcoleResumeDto }) ecole: EcoleResumeDto;
  @ApiProperty({ enum: StatutUtilisateur }) statut: StatutUtilisateur;
  @ApiProperty() hors_domaine: boolean;
  @ApiProperty({ description: 'Le compte se connecte avec un mot de passe (administrateur)' })
  connexion_par_mot_de_passe: boolean;
  @ApiProperty({ type: [RoleResumeDto] }) roles: RoleResumeDto[];
  @ApiPropertyOptional() derniere_connexion_a: Date | null;
  @ApiProperty() cree_a: Date;
  @ApiProperty() mis_a_jour_a: Date;
}

export class PaginatedUtilisateursResponseDto {
  @ApiProperty({ type: [UtilisateurResponseDto] }) data: UtilisateurResponseDto[];
  @ApiProperty() total: number;
  @ApiProperty() page: number;
  @ApiProperty() limit: number;
  @ApiProperty() totalPages: number;
}

export class StatistiquesUtilisateursDto {
  @ApiProperty() total: number;
  @ApiProperty() actifs: number;
  @ApiProperty() invites: number;
  @ApiProperty() suspendus: number;
  @ApiProperty() hors_domaine: number;
}

/** Résultat minimal de la recherche par email exact (README Écoles, 9.2). */
export class ResultatRechercheEmailDto {
  @ApiProperty() id: string;
  @ApiProperty() email: string;
  @ApiProperty() nom: string;
  @ApiPropertyOptional() prenom: string | null;
}
