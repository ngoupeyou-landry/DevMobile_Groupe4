import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { administrateurGuard } from './administrateur.guard';
import { SessionService } from '../services/session.service';
import { UtilisateurSession } from '../models/utilisateur-session';

describe('administrateurGuard (signalements, audit)', () => {
  let session: SessionService;

  const utilisateur = (changements: Partial<UtilisateurSession>): UtilisateurSession => ({
    id: '1',
    email: 'personne@ecole.cm',
    nom: 'Personne',
    permissions: ['interroger'],
    ...changements,
  });

  const executer = () =>
    TestBed.runInInjectionContext(() =>
      administrateurGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    session = TestBed.inject(SessionService);
  });

  it('laisse passer un administrateur d’école', () => {
    session.definirUtilisateur(utilisateur({ ecolesAdministrees: ['ecole-a'] }));
    expect(session.estAdministrateur()).toBe(true);
    expect(executer()).toBe(true);
  });

  it('laisse passer un administrateur de plateforme', () => {
    session.definirUtilisateur(utilisateur({ estAdminPlateforme: true }));
    expect(executer()).toBe(true);
  });

  it('renvoie un simple utilisateur vers « accès refusé »', () => {
    session.definirUtilisateur(utilisateur({ ecolesAdministrees: [] }));
    const resultat = executer();
    expect(resultat).toBeInstanceOf(UrlTree);
    expect(TestBed.inject(Router).serializeUrl(resultat as UrlTree)).toBe('/acces-refuse');
  });
});
