import { Injectable, Logger } from '@nestjs/common';
import { AuditRepository, NouvelleEntreeAudit } from './audit.repository';

/**
 * Écriture dans le journal d'audit. Utilisé par l'API ET par le Worker.
 *
 * Règle : tracer ne doit JAMAIS faire échouer l'action tracée (elle a déjà eu lieu quand
 * l'événement arrive). Un échec d'écriture est journalisé en erreur, sans être propagé.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly repository: AuditRepository) {}

  async enregistrer(entree: NouvelleEntreeAudit): Promise<void> {
    try {
      await this.repository.ajouter(entree);
    } catch (err: any) {
      this.logger.error(`Trace d’audit perdue (${entree.action}) : ${err?.message ?? 'erreur inconnue'}`);
    }
  }
}
