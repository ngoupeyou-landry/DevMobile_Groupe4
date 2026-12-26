import { computed, Injectable, signal, Signal } from '@angular/core';
import { Permission } from '../models/permission';
import { UtilisateurSession } from '../models/utilisateur-session';

@Injectable({
  providedIn: 'root',
})
export class SessionService {
  private readonly _jetonAcces = signal<string | null>(null);
  private readonly _utilisateur = signal<UtilisateurSession | null>(null);
  private readonly _initialisee = signal<boolean>(false);

  readonly jetonAcces: Signal<string | null> = this._jetonAcces.asReadonly();
  readonly utilisateur: Signal<UtilisateurSession | null> = this._utilisateur.asReadonly();
  readonly initialisee: Signal<boolean> = this._initialisee.asReadonly();

  readonly estAuthentifie: Signal<boolean> = computed(
    () => this._jetonAcces() !== null && this._utilisateur() !== null,
  );

  readonly permissions: Signal<readonly Permission[]> = computed(
    () => this._utilisateur()?.permissions ?? [],
  );

  definirJeton(jeton: string | null): void {
    this._jetonAcces.set(jeton);
  }

  definirUtilisateur(utilisateur: UtilisateurSession | null): void {
    this._utilisateur.set(utilisateur);
  }

  definirSession(utilisateur: UtilisateurSession, jeton: string): void {
    this._utilisateur.set(utilisateur);
    this._jetonAcces.set(jeton);
  }

  marquerInitialisee(): void {
    this._initialisee.set(true);
  }

  effacerSession(): void {
    this._utilisateur.set(null);
    this._jetonAcces.set(null);
  }

  obtenirJeton(): string | null {
    return this._jetonAcces();
  }

  readonly estAdminPlateforme: Signal<boolean> = computed(
    () => this._utilisateur()?.estAdminPlateforme ?? false,
  );

  /**
   * Administrateur d'au moins une école, ou de la plateforme : accès aux écrans de supervision
   * (signalements, audit). Le backend applique la même règle.
   */
  readonly estAdministrateur: Signal<boolean> = computed(() => {
    const utilisateur = this._utilisateur();
    return !!utilisateur && (!!utilisateur.estAdminPlateforme || (utilisateur.ecolesAdministrees?.length ?? 0) > 0);
  });

  /** L'utilisateur possède-t-il cette permission dans au moins une école ? */
  aPermission(code: string): boolean {
    const userPermissions = this.permissions();
    return userPermissions.includes(code as Permission);
  }

  /**
   * Écoles dans lesquelles l'utilisateur possède la permission.
   * `null` signifie « toutes les écoles » (administrateur de plateforme).
   * Ce n'est qu'un confort d'affichage : le backend vérifie toujours les droits.
   */
  ecolesPour(code: string): string[] | null {
    const utilisateur = this._utilisateur();
    if (!utilisateur) return [];
    if (utilisateur.estAdminPlateforme && utilisateur.permissions.includes(code as Permission)) {
      return null;
    }
    return Object.entries(utilisateur.permissionsParEcole ?? {})
      .filter(([, codes]) => codes.includes(code as Permission))
      .map(([ecoleId]) => ecoleId);
  }

  /** L'utilisateur possède-t-il la permission dans cette école ? */
  peutDansEcole(code: string, ecoleId: string | null | undefined): boolean {
    const ecoles = this.ecolesPour(code);
    return ecoles === null || (!!ecoleId && ecoles.includes(ecoleId));
  }
}
