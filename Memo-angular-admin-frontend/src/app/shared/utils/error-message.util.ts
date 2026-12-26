import { HttpErrorResponse } from '@angular/common/http';

/**
 * Message lisible d'une erreur d'API : le message renvoyé par le backend s'il existe
 * (chaîne ou liste de messages de validation), sinon un message générique selon le statut.
 */
export function messageApi(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    const corps = err.error as { message?: unknown } | null;
    const message = corps?.message;
    if (typeof message === 'string' && message.trim()) {
      return message;
    }
    if (Array.isArray(message) && message.length > 0) {
      return message.join(' ');
    }
    return messageErreur(err);
  }
  return 'Une erreur inattendue est survenue.';
}

/** Code métier éventuel renvoyé par le backend (ex. : CONFIRMATION_HORS_DOMAINE_REQUISE). */
export function codeErreurApi(err: unknown): string | null {
  if (err instanceof HttpErrorResponse) {
    const code = (err.error as { code?: unknown } | null)?.code;
    return typeof code === 'string' ? code : null;
  }
  return null;
}

export function messageErreur(err: HttpErrorResponse): string {
  if (err.status === 0) {
    return 'Impossible de joindre le serveur. Veuillez vérifier votre connexion réseau.';
  }

  switch (err.status) {
    case 400:
      return 'La requête envoyée est invalide.';
    case 403:
      return "Vous n'avez pas les permissions nécessaires pour effectuer cette action.";
    case 404:
      return 'La ressource demandée est introuvable.';
    case 409:
      return "Un conflit est survenu avec l'état actuel de la ressource.";
    case 422:
      return 'Les données transmises sont non traitables ou incorrectes.';
    case 429:
      return 'Trop de requêtes ont été envoyées. Veuillez patienter un instant.';
    default:
      if (err.status >= 500 && err.status < 600) {
        return 'Une erreur serveur est survenue. Veuillez réessayer ultérieurement.';
      }
      return 'Une erreur inattendue est survenue.';
  }
}
