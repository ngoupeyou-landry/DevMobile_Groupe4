import { Injectable, Logger } from '@nestjs/common';

/** Ce qu'Affectations a besoin de savoir d'une personne pour contrôler ses droits. */
export interface ProfilUtilisateur {
  id: string;
  email: string;
  nom: string;
  prenom: string | null;
  /** École de rattachement (et école administrée pour un Administrateur école). */
  ecole_id: string;
  statut: 'invite' | 'actif' | 'suspendu';
  supprime: boolean;
}

/**
 * Port `PROFIL_UTILISATEUR_PORT` (document d'interaction, 4.2).
 *
 * Affectations a besoin de l'école et du statut d'une personne, mais Utilisateurs est situé
 * au-dessus d'Affectations : l'importer créerait un cycle. Affectations définit donc cette
 * interface, et Utilisateurs enregistre son implémentation au démarrage.
 */
export interface ProfilUtilisateurPort {
  obtenirProfil(utilisateurId: string): Promise<ProfilUtilisateur | null>;
}

@Injectable()
export class ProfilUtilisateurPortRegistre implements ProfilUtilisateurPort {
  private readonly logger = new Logger(ProfilUtilisateurPortRegistre.name);
  private implementation: ProfilUtilisateurPort | null = null;

  enregistrer(implementation: ProfilUtilisateurPort): void {
    this.implementation = implementation;
  }

  async obtenirProfil(utilisateurId: string): Promise<ProfilUtilisateur | null> {
    if (!this.implementation) {
      // Sans implémentation, on ne peut rien vérifier : on refuse par prudence.
      this.logger.error('PROFIL_UTILISATEUR_PORT sans implémentation : profil considéré introuvable');
      return null;
    }
    return this.implementation.obtenirProfil(utilisateurId);
  }
}

/** Jeton d'injection du port (le registre lui-même). */
export const PROFIL_UTILISATEUR_PORT = ProfilUtilisateurPortRegistre;
