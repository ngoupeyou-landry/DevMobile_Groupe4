/**
 * API publique du module Audit.
 *
 * Les autres modules n'appellent PAS l'audit : ils émettent leurs événements, que l'audit écoute.
 */
export { AuditModule } from './audit.module';
export { AuditEcritureModule } from './audit-ecriture.module';
export { CategorieAudit, ResultatAudit } from './entities/entree-audit.entity';
