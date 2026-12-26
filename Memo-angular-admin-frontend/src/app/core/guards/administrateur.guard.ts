import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from '../services/session.service';

/** Écrans de supervision (signalements, audit) : administrateurs d'école ou de plateforme. */
export const administrateurGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  return session.estAdministrateur() ? true : inject(Router).createUrlTree(['/acces-refuse']);
};
