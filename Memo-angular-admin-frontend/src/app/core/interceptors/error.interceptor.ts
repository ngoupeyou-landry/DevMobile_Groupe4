import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ToastService } from '@shared/ui/toast/toast.service';
import { messageApi } from '@shared/utils/error-message.util';
import { SKIP_AUTH_REFRESH, SKIP_ERROR_TOAST } from '../http/http-context';

/**
 * Affiche un toast pour toute erreur d'API (sauf 401, gérée par l'intercepteur d'authentification),
 * avec le message renvoyé par le backend quand il existe.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toastService = inject(ToastService);

  return next(req).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse) {
        const silencieux = req.context.get(SKIP_AUTH_REFRESH) || req.context.get(SKIP_ERROR_TOAST);
        if (err.status !== 401 && !silencieux) {
          toastService.error(messageApi(err));
        }
      }
      return throwError(() => err);
    }),
  );
};
