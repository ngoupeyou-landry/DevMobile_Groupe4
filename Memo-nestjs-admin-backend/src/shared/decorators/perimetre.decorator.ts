import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { PerimetreAppelant } from '../acces/perimetre';

/**
 * Injecte dans un contrôleur le périmètre de l'appelant calculé par le PermissionGuard.
 */
export const Perimetre = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): PerimetreAppelant => {
    const request = ctx.switchToHttp().getRequest();
    return request.perimetre as PerimetreAppelant;
  },
);
