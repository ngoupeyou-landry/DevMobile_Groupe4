import { SetMetadata } from '@nestjs/common';
import { Permission } from '../enums/permission.enum';

export const PERMISSIONS_KEY = 'permissions';

/**
 * Permissions exigées par une route. Placé sur une méthode, il remplace celui de la
 * classe ; `@Permissions()` sans argument rend une route accessible à tout compte
 * authentifié et actif.
 */
export const Permissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
