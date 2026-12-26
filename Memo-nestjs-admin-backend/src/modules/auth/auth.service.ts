import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { GoogleVerifierService } from './google-verifier.service';
import { PasswordService } from './password.service';
import { AuthTokensResult, TokenService } from './token.service';
import { UtilisateursService } from '../utilisateurs/utilisateurs.service';
import { EcolesService } from '../ecoles/ecoles.service';
import { StatutEcole } from '../ecoles/entities/ecole.entity';
import { StatutUtilisateur, Utilisateur } from '../utilisateurs/entities/utilisateur.entity';
import { AccesService } from '../affectations';

export interface UserProfileResponse {
  id: string;
  email: string;
  nom: string;
  prenom: string | null;
  ecoleId: string;
  statut: string;
  /** Union de toutes les permissions actives (codes du catalogue). */
  permissions: string[];
  estAdminPlateforme: boolean;
  ecolesAdministrees: string[];
  /** Permissions par école (ecoleId → codes). */
  permissionsParEcole: Record<string, string[]>;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly googleVerifier: GoogleVerifierService,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly utilisateursService: UtilisateursService,
    private readonly ecolesService: EcolesService,
    private readonly accesService: AccesService,
  ) {}

  async loginWithGoogle(idToken: string): Promise<AuthTokensResult> {
    const verified = await this.googleVerifier.verify(idToken);

    // Aucun compte n'est créé automatiquement : il doit avoir été pré-enregistré (et non supprimé)
    const utilisateur = await this.utilisateursService.findByEmail(verified.email);
    if (!utilisateur) {
      this.logger.warn(`Échec de connexion Google: compte inexistant pour ${verified.email}`);
      throw new UnauthorizedException('Identifiants invalides');
    }

    if (utilisateur.statut === StatutUtilisateur.SUSPENDU) {
      this.logger.warn(`Échec de connexion Google: compte suspendu pour l'ID ${utilisateur.id}`);
      throw new UnauthorizedException('Identifiants invalides');
    }

    const ecole = await this.ecolesService.findById(utilisateur.ecole_id);
    if (!ecole || ecole.statut !== StatutEcole.ACTIVE) {
      this.logger.warn(`Échec de connexion Google: école inexistante ou inactive (${utilisateur.ecole_id})`);
      throw new UnauthorizedException('Identifiants invalides');
    }

    // Un compte « hors domaine » a été confirmé par un administrateur : le domaine n'est pas comparé.
    // Les autres contrôles (jeton Google valide, email vérifié, google_sub, statut) restent exigés.
    if (!utilisateur.hors_domaine) {
      if (!ecole.domaine_google) {
        this.logger.warn(
          `Échec de connexion Google: pas de domaine_google configuré pour l'école ${utilisateur.ecole_id}`,
        );
        throw new UnauthorizedException('Identifiants invalides');
      }

      const domaineAttendu = ecole.domaine_google.trim().toLowerCase();
      const domaineRecu = verified.hostedDomain?.trim().toLowerCase();

      if (!domaineRecu || domaineRecu !== domaineAttendu) {
        this.logger.warn(
          `Échec de connexion Google: domaine Google invalide pour l'utilisateur ${utilisateur.id} (reçu: ${domaineRecu ?? 'aucun'}, attendu: ${domaineAttendu})`,
        );
        throw new UnauthorizedException('Identifiants invalides');
      }
    }

    if (!utilisateur.google_sub) {
      await this.utilisateursService.update(utilisateur.id, {
        google_sub: verified.sub,
      });
      utilisateur.google_sub = verified.sub;
    } else if (utilisateur.google_sub !== verified.sub) {
      this.logger.warn(
        `Échec de connexion Google: google_sub mismatch pour l'utilisateur ${utilisateur.id}`,
      );
      throw new UnauthorizedException('Identifiants invalides');
    }

    if (utilisateur.statut === StatutUtilisateur.INVITE) {
      await this.utilisateursService.update(utilisateur.id, {
        statut: StatutUtilisateur.ACTIF,
      });
      utilisateur.statut = StatutUtilisateur.ACTIF;
    }

    return this.emettreSession(utilisateur);
  }

  async loginWithPassword(email: string, motDePasse: string): Promise<AuthTokensResult> {
    const emailNettoye = (email || '').trim().toLowerCase();

    const utilisateur = await this.utilisateursService.findByEmail(emailNettoye, true);

    if (!utilisateur || !utilisateur.mot_de_passe_hash) {
      await this.passwordService.verifyFactice(motDePasse);
      this.logger.warn(
        `Échec de connexion mot de passe: compte inexistant ou sans mot de passe pour ${emailNettoye}`,
      );
      throw new UnauthorizedException('Identifiants invalides');
    }

    const motDePasseValide = await this.passwordService.verify(
      motDePasse,
      utilisateur.mot_de_passe_hash,
    );
    if (!motDePasseValide) {
      this.logger.warn(`Échec de connexion mot de passe: mot de passe erroné pour ${utilisateur.id}`);
      throw new UnauthorizedException('Identifiants invalides');
    }

    if (
      utilisateur.statut === StatutUtilisateur.SUSPENDU ||
      utilisateur.statut === StatutUtilisateur.INVITE
    ) {
      this.logger.warn(
        `Échec de connexion mot de passe: statut non autorisé (${utilisateur.statut}) pour ${utilisateur.id}`,
      );
      throw new UnauthorizedException('Identifiants invalides');
    }

    if (!(await this.ecolesService.estActive(utilisateur.ecole_id))) {
      this.logger.warn(`Échec de connexion mot de passe: école inactive pour ${utilisateur.id}`);
      throw new UnauthorizedException('Identifiants invalides');
    }

    return this.emettreSession(utilisateur);
  }

  async refresh(refreshToken: string): Promise<AuthTokensResult> {
    return this.tokenService.faireTourner(refreshToken);
  }

  async logout(refreshToken?: string): Promise<void> {
    if (refreshToken) {
      await this.tokenService.revoquer(refreshToken);
    }
  }

  /**
   * Profil de l'utilisateur connecté. Les permissions viennent des affectations
   * (le jeton ne contient que `sub`).
   */
  async me(utilisateurId: string): Promise<UserProfileResponse> {
    const utilisateur = await this.utilisateursService.findById(utilisateurId);
    const perimetre = utilisateur ? await this.accesService.resoudre(utilisateurId) : null;
    if (!utilisateur || !perimetre) {
      throw new UnauthorizedException('Identifiants invalides');
    }

    return {
      id: utilisateur.id,
      email: utilisateur.email,
      nom: utilisateur.nom,
      prenom: utilisateur.prenom,
      ecoleId: utilisateur.ecole_id,
      statut: utilisateur.statut,
      permissions: perimetre.permissions,
      estAdminPlateforme: perimetre.estAdminPlateforme,
      ecolesAdministrees: perimetre.ecolesAdministrees,
      permissionsParEcole: perimetre.permissionsParEcole,
    };
  }

  private async emettreSession(utilisateur: Utilisateur): Promise<AuthTokensResult> {
    const accessToken = await this.tokenService.signerAcces(utilisateur.id);
    const refreshToken = await this.tokenService.emettreRefresh(utilisateur.id);
    await this.utilisateursService.marquerConnexion(utilisateur.id);

    return {
      accessToken,
      refreshToken,
      expiresIn: 15 * 60,
      utilisateur: {
        id: utilisateur.id,
        email: utilisateur.email,
        nom: utilisateur.nom,
        ecoleId: utilisateur.ecole_id,
      },
    };
  }
}
