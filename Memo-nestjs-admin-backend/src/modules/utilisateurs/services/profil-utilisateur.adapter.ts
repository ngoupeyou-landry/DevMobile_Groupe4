import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  ProfilUtilisateur,
  ProfilUtilisateurPort,
  ProfilUtilisateurPortRegistre,
} from '../../affectations';
import { UtilisateurRepository } from '../repositories/utilisateur.repository';

/**
 * Implémentation de PROFIL_UTILISATEUR_PORT, défini par le module Affectations.
 * Elle est enregistrée au démarrage : Affectations n'importe jamais le module Utilisateurs.
 */
@Injectable()
export class ProfilUtilisateurAdapter implements ProfilUtilisateurPort, OnModuleInit {
  constructor(
    private readonly repository: UtilisateurRepository,
    private readonly registre: ProfilUtilisateurPortRegistre,
  ) {}

  onModuleInit(): void {
    this.registre.enregistrer(this);
  }

  async obtenirProfil(utilisateurId: string): Promise<ProfilUtilisateur | null> {
    const u = await this.repository.trouverParIdInclusSupprimes(utilisateurId);
    if (!u) return null;
    return {
      id: u.id,
      email: u.email,
      nom: u.nom,
      prenom: u.prenom,
      ecole_id: u.ecole_id,
      statut: u.statut,
      supprime: u.supprime_a !== null,
    };
  }
}
