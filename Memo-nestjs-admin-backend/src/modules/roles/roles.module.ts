import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PermissionEntity } from './entities/permission.entity';
import { Role } from './entities/role.entity';
import { RoleEntree } from './entities/role-entree.entity';
import { RoleEntreePermission } from './entities/role-entree-permission.entity';
import { RoleRepository } from './repositories/role.repository';
import { UsageRolePortRegistre } from './services/usage-role.port';
import { RolesService } from './roles.service';
import { RolesController } from './controllers/roles.controller';
import { PermissionsController } from './controllers/permissions.controller';
import { RolesEventsListener } from './listeners/roles-events.listener';
import { EspacesDocumentairesModule } from '../espaces-documentaires';

/**
 * Module « Rôles et Permissions » : le catalogue des permissions et les rôles (gabarits).
 * Il n'accorde aucun droit : il est lu par Affectations au moment de matérialiser un rôle.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([PermissionEntity, Role, RoleEntree, RoleEntreePermission]),
    EspacesDocumentairesModule,
  ],
  // PermissionsController est déclaré avant RolesController pour que `roles/permissions`
  // ne soit pas capturé par la route `roles/:id`.
  controllers: [PermissionsController, RolesController],
  providers: [RoleRepository, UsageRolePortRegistre, RolesService, RolesEventsListener],
  exports: [RolesService, UsageRolePortRegistre],
})
export class RolesModule {}
