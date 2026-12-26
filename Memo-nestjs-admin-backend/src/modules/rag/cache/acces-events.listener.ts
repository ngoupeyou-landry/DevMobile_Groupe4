import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EVENEMENTS } from '../../../shared/events/noms-evenements';
import { AccesCacheService } from './acces-cache.service';

/**
 * Invalide le cache des droits dès qu'un événement peut changer la liste des espaces accessibles.
 * Réactions synchrones : l'invalidation est faite avant que la requête suivante ne lise le cache.
 */
@Injectable()
export class AccesEventsListener {
  constructor(private readonly cache: AccesCacheService) {}

  // Une seule personne concernée
  @OnEvent(EVENEMENTS.AFFECTATION_MODIFIEE)
  @OnEvent(EVENEMENTS.AFFECTATION_REVOQUEE)
  @OnEvent(EVENEMENTS.AFFECTATION_SUSPENDUE)
  @OnEvent(EVENEMENTS.UTILISATEUR_MODIFIE)
  @OnEvent(EVENEMENTS.UTILISATEUR_SUSPENDU)
  @OnEvent(EVENEMENTS.UTILISATEUR_REACTIVE)
  @OnEvent(EVENEMENTS.UTILISATEUR_SUPPRIME)
  async surChangementPersonne(evenement: { utilisateurId?: string }): Promise<void> {
    if (evenement?.utilisateurId) {
      await this.cache.invaliderUtilisateur(evenement.utilisateurId);
    } else {
      await this.cache.toutInvalider();
    }
  }

  // Beaucoup de personnes peuvent être concernées : tout est invalidé d'un coup
  @OnEvent(EVENEMENTS.ESPACE_CREE)
  @OnEvent(EVENEMENTS.ESPACE_DEPLACE)
  @OnEvent(EVENEMENTS.ESPACE_DESACTIVE)
  @OnEvent(EVENEMENTS.ESPACE_REACTIVE)
  @OnEvent(EVENEMENTS.ESPACE_SUPPRIME)
  @OnEvent(EVENEMENTS.ECOLE_SUSPENDUE)
  @OnEvent(EVENEMENTS.ECOLE_DESACTIVEE)
  @OnEvent(EVENEMENTS.ECOLE_REACTIVEE)
  @OnEvent(EVENEMENTS.ROLE_MODIFIE)
  @OnEvent(EVENEMENTS.ROLE_ARCHIVE)
  @OnEvent(EVENEMENTS.ROLE_RESTAURE)
  @OnEvent(EVENEMENTS.ROLE_SUPPRIME)
  async surChangementGlobal(): Promise<void> {
    await this.cache.toutInvalider();
  }
}
