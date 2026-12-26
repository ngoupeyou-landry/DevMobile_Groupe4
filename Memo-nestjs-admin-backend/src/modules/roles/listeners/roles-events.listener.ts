import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { RolesService } from '../roles.service';
import { EspaceCreeEvent, EspaceSupprimeEvent, RoleSystemeEspace } from '../../espaces-documentaires';
import { EVENEMENTS } from '../../../shared/events/noms-evenements';

/**
 * Réactions du module Rôles aux événements des autres modules.
 * Chaque traitement est idempotent et n'interrompt jamais l'émetteur.
 */
@Injectable()
export class RolesEventsListener {
  private readonly logger = new Logger(RolesEventsListener.name);

  constructor(private readonly rolesService: RolesService) {}

  /** Création de l'espace public d'une école → création de son rôle « Parent/invité ». */
  @OnEvent(EVENEMENTS.ESPACE_CREE, { async: true })
  async surEspaceCree(event: EspaceCreeEvent): Promise<void> {
    try {
      const espace = event?.espace;
      if (!espace || espace.role_systeme !== RoleSystemeEspace.PUBLIC) return;
      await this.rolesService.creerRoleParentInvite(espace.ecole_id, espace.id);
    } catch (err: any) {
      this.logger.error(`Création du rôle Parent/invité impossible : ${err?.message}`);
    }
  }

  /** Suppression d'un espace → entrées retirées ou marquées invalides. */
  @OnEvent(EVENEMENTS.ESPACE_SUPPRIME, { async: true })
  async surEspaceSupprime(event: EspaceSupprimeEvent): Promise<void> {
    try {
      if (!event?.espaceId) return;
      await this.rolesService.traiterEspaceSupprime(event.espaceId);
    } catch (err: any) {
      this.logger.error(`Traitement de la suppression d'espace impossible : ${err?.message}`);
    }
  }

  /** Révocation d'affectations → purge des entrées invalides devenues inutilisées. */
  @OnEvent(EVENEMENTS.AFFECTATION_REVOQUEE, { async: true })
  async surAffectationRevoquee(): Promise<void> {
    try {
      await this.rolesService.purgerEntreesInvalides();
    } catch (err: any) {
      this.logger.error(`Purge des entrées invalides impossible : ${err?.message}`);
    }
  }
}
