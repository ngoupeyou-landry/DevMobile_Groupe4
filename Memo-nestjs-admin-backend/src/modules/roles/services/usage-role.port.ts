import { Injectable, Logger } from '@nestjs/common';
import { ModeEspace } from '../entities/role-entree.entity';

/**
 * Port `USAGE_ROLE_PORT` (document d'interaction, 4.2).
 *
 * Rôles a besoin de savoir combien d'affectations utilisent un rôle ou une entrée avant un
 * retrait ou une suppression. Cette information appartient au module Affectations, situé
 * au-dessus de Rôles : l'importer créerait un cycle. Rôles définit donc l'interface, et
 * Affectations enregistre son implémentation au démarrage (`enregistrer`).
 */
export interface UsageRolePort {
  /** Attributions actives ou suspendues de ce rôle. */
  compterAttributionsActives(roleId: string): Promise<number>;
  /** Affectations actives produites par une entrée du rôle. */
  compterUsageEntree(roleId: string, mode: ModeEspace, espaceId: string | null): Promise<number>;
}

@Injectable()
export class UsageRolePortRegistre implements UsageRolePort {
  private readonly logger = new Logger(UsageRolePortRegistre.name);
  private implementation: UsageRolePort | null = null;

  enregistrer(implementation: UsageRolePort): void {
    this.implementation = implementation;
  }

  async compterAttributionsActives(roleId: string): Promise<number> {
    return this.obtenir().compterAttributionsActives(roleId);
  }

  async compterUsageEntree(roleId: string, mode: ModeEspace, espaceId: string | null): Promise<number> {
    return this.obtenir().compterUsageEntree(roleId, mode, espaceId);
  }

  private obtenir(): UsageRolePort {
    if (!this.implementation) {
      // Ne doit pas arriver en production : AffectationsModule enregistre l'implémentation.
      // Par prudence, on bloque les retraits plutôt que de les autoriser.
      this.logger.error('USAGE_ROLE_PORT sans implémentation : retraits bloqués par prudence');
      return {
        compterAttributionsActives: async () => Number.MAX_SAFE_INTEGER,
        compterUsageEntree: async () => Number.MAX_SAFE_INTEGER,
      };
    }
    return this.implementation;
  }
}

/** Jeton d'injection du port (le registre lui-même). */
export const USAGE_ROLE_PORT = UsageRolePortRegistre;
