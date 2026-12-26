import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { AffectationsService } from '../affectations.service';
import { EspaceSupprimeEvent } from '../../espaces-documentaires';
import {
  EVENEMENTS,
  EvenementRole,
  EvenementUtilisateur,
} from '../../../shared/events/noms-evenements';

/**
 * Réactions du module Affectations. Les traitements sont idempotents et n'interrompent
 * jamais l'émetteur (erreurs journalisées).
 */
@Injectable()
export class AffectationsEventsListener {
  private readonly logger = new Logger(AffectationsEventsListener.name);

  constructor(private readonly service: AffectationsService) {}

  @OnEvent(EVENEMENTS.ROLE_MODIFIE, { async: true })
  async surRoleModifie(event: EvenementRole): Promise<void> {
    await this.executer('recalcul après role.updated', () => this.service.surRoleModifie(event.roleId));
  }

  @OnEvent(EVENEMENTS.ESPACE_SUPPRIME, { async: true })
  async surEspaceSupprime(event: EspaceSupprimeEvent): Promise<void> {
    await this.executer('révocation après espace.deleted', () => this.service.surEspaceSupprime(event.espaceId));
  }

  @OnEvent(EVENEMENTS.UTILISATEUR_SUSPENDU, { async: true })
  async surUtilisateurSuspendu(event: EvenementUtilisateur): Promise<void> {
    await this.executer('suspension des affectations', () =>
      this.service.surUtilisateurSuspendu(event.utilisateurId ?? event.id),
    );
  }

  @OnEvent(EVENEMENTS.UTILISATEUR_REACTIVE, { async: true })
  async surUtilisateurReactive(event: EvenementUtilisateur): Promise<void> {
    await this.executer('réactivation des affectations', () =>
      this.service.surUtilisateurReactive(event.utilisateurId ?? event.id),
    );
  }

  @OnEvent(EVENEMENTS.UTILISATEUR_SUPPRIME, { async: true })
  async surUtilisateurSupprime(event: EvenementUtilisateur): Promise<void> {
    await this.executer('révocation après suppression du compte', () =>
      this.service.surUtilisateurSupprime(event.utilisateurId ?? event.id),
    );
  }

  private async executer(libelle: string, travail: () => Promise<void>): Promise<void> {
    try {
      await travail();
    } catch (err: any) {
      this.logger.error(`Échec : ${libelle} — ${err?.message}`, err?.stack);
    }
  }
}
