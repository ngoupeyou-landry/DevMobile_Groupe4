import { HttpContext, HttpContextToken } from '@angular/common/http';

export const SKIP_AUTH_REFRESH = new HttpContextToken<boolean>(() => false);

/**
 * Désactive le toast d'erreur automatique de l'intercepteur, pour une requête dont l'écran
 * traite lui-même l'erreur (ex. : confirmation « hors domaine » à la création d'un compte).
 */
export const SKIP_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

export function sansToastErreur(): HttpContext {
  return new HttpContext().set(SKIP_ERROR_TOAST, true);
}
