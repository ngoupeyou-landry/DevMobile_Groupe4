/**
 * API publique du module « Rôles et Permissions ».
 */
export { RolesModule } from './roles.module';
export { RolesService } from './roles.service';
export type { DefinitionRole, DefinitionEntree } from './roles.service';
export { USAGE_ROLE_PORT, UsageRolePortRegistre } from './services/usage-role.port';
export type { UsageRolePort } from './services/usage-role.port';
export { CodeSystemeRole, StatutRole } from './entities/role.entity';
export { ModeEspace, StatutEntree } from './entities/role-entree.entity';
