import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EntityManager } from 'typeorm';
import {
  QuotaService,
  calculerPart,
  debutPeriodeSuivante,
  niveauxFranchis,
  periodeDe,
} from './quota.service';
import { ParametresPeriode, QuotaRepository, UsageEcole, UsageUtilisateur } from './quota.repository';
import { EcolesService, ModeDepassement } from '../../ecoles';
import { UtilisateursService } from '../../utilisateurs';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

/** Dépôt en mémoire, même comportement que les requêtes SQL. */
class QuotaRepositoryMemoire {
  ecoles = new Map<string, UsageEcole>();
  personnes = new Map<string, UsageUtilisateur>();

  async transaction<T>(travail: (m: EntityManager) => Promise<T>): Promise<T> {
    return travail({} as EntityManager);
  }
  async lireEcole(ecoleId: string, periode: string) {
    const u = this.ecoles.get(`${ecoleId}|${periode}`);
    return u ? { ...u } : null;
  }
  async lireUtilisateur(utilisateurId: string, periode: string) {
    const u = this.personnes.get(`${utilisateurId}|${periode}`);
    return u ? { ...u } : null;
  }
  async initialiserEcole(_m: EntityManager, p: ParametresPeriode) {
    const cle = `${p.ecoleId}|${p.periode}`;
    if (this.ecoles.has(cle)) return;
    this.ecoles.set(cle, {
      ecole_id: p.ecoleId,
      periode: p.periode,
      questions: 0,
      quota_reference: p.quota,
      nb_comptes: p.nbComptes,
      part_utilisateur: p.part,
      alerte_seuil_envoyee: false,
      alerte_max_envoyee: false,
    });
  }
  async recalculerEcole(_m: EntityManager, p: ParametresPeriode) {
    const u = this.ecoles.get(`${p.ecoleId}|${p.periode}`)!;
    Object.assign(u, { quota_reference: p.quota, nb_comptes: p.nbComptes, part_utilisateur: p.part });
    Object.assign(u, { alerte_seuil_envoyee: false, alerte_max_envoyee: false });
  }
  async initialiserUtilisateur(_m: EntityManager, utilisateurId: string, ecoleId: string, periode: string) {
    const cle = `${utilisateurId}|${periode}`;
    if (!this.personnes.has(cle)) {
      this.personnes.set(cle, {
        utilisateur_id: utilisateurId,
        periode,
        ecole_id: ecoleId,
        questions: 0,
        alerte_seuil_envoyee: false,
        alerte_max_envoyee: false,
      });
    }
  }
  async incrementer(_m: EntityManager, ecoleId: string, utilisateurId: string, periode: string) {
    this.ecoles.get(`${ecoleId}|${periode}`)!.questions++;
    this.personnes.get(`${utilisateurId}|${periode}`)!.questions++;
  }
  async decrementer(ecoleId: string, utilisateurId: string, periode: string) {
    const e = this.ecoles.get(`${ecoleId}|${periode}`)!;
    const p = this.personnes.get(`${utilisateurId}|${periode}`)!;
    e.questions = Math.max(e.questions - 1, 0);
    p.questions = Math.max(p.questions - 1, 0);
  }
  async marquerAlertesEcole(_m: EntityManager, ecoleId: string, periode: string, a: { seuil?: boolean; max?: boolean }) {
    const u = this.ecoles.get(`${ecoleId}|${periode}`)!;
    u.alerte_seuil_envoyee ||= !!a.seuil;
    u.alerte_max_envoyee ||= !!a.max;
  }
  async marquerAlertesUtilisateur(_m: EntityManager, id: string, periode: string, a: { seuil?: boolean; max?: boolean }) {
    const u = this.personnes.get(`${id}|${periode}`)!;
    u.alerte_seuil_envoyee ||= !!a.seuil;
    u.alerte_max_envoyee ||= !!a.max;
  }
}

const DATE = new Date('2026-12-15T10:00:00Z');

function personne(id: string, changements: Partial<PerimetreAppelant> = {}): PerimetreAppelant {
  return {
    utilisateurId: id,
    ecoleRattachementId: 'ecole',
    estAdminPlateforme: false,
    ecolesAdministrees: [],
    permissions: [],
    permissionsParEcole: {},
    ...changements,
  } as unknown as PerimetreAppelant;
}

function preparer(ecole: { quota: number | null; mode?: ModeDepassement; seuil?: number }, nbComptes = 2) {
  const repository = new QuotaRepositoryMemoire();
  const parametresEcole = {
    quota_questions_mois: ecole.quota,
    mode_depassement: ecole.mode ?? ModeDepassement.BLOCAGE,
    seuil_alerte_pct: ecole.seuil ?? 80,
  };
  const ecoles = { findById: vi.fn().mockResolvedValue(parametresEcole) };
  const utilisateurs = { compterComptesQuota: vi.fn().mockResolvedValue(nbComptes) };
  const evenements = new EventEmitter2();
  const emis = vi.spyOn(evenements, 'emit');
  const service = new QuotaService(
    repository as unknown as QuotaRepository,
    ecoles as unknown as EcolesService,
    utilisateurs as unknown as UtilisateursService,
    evenements,
    { get: () => undefined } as unknown as ConfigService,
  );
  return { service, repository, utilisateurs, emis, parametresEcole };
}

describe('Règles de calcul du quota', () => {
  it('part = quota ÷ comptes, arrondi vers le bas', () => {
    expect(calculerPart(100, 3)).toBe(33);
    expect(calculerPart(10, 0)).toBe(10);
  });

  it('période et remise à zéro dans le fuseau de la plateforme', () => {
    // 31 décembre 23h30 UTC = 1er janvier 0h30 à Douala (UTC+1)
    expect(periodeDe(new Date('2026-12-31T23:30:00Z'), 'Africa/Douala')).toBe('2027-01');
    expect(debutPeriodeSuivante('2026-12')).toBe('2027-01-01');
    expect(debutPeriodeSuivante('2026-04')).toBe('2026-05-01');
  });

  it('chaque alerte n’est annoncée qu’une fois', () => {
    const rien = { alerte_seuil_envoyee: false, alerte_max_envoyee: false };
    expect(niveauxFranchis(7, 10, 80, rien)).toEqual({ seuil: false, max: false });
    expect(niveauxFranchis(8, 10, 80, rien)).toEqual({ seuil: true, max: false });
    expect(niveauxFranchis(10, 10, 80, { alerte_seuil_envoyee: true, alerte_max_envoyee: false })).toEqual({
      seuil: false,
      max: true,
    });
    expect(niveauxFranchis(5, null, 80, rien)).toEqual({ seuil: false, max: false });
  });
});

describe('Réserver une question', () => {
  it('administrateurs : ni limités, ni comptés', async () => {
    const { service, repository } = preparer({ quota: 1 });
    const adminEcole = await service.reserver(personne('ae', { ecolesAdministrees: ['ecole'] }), DATE);
    const adminPlateforme = await service.reserver(personne('ap', { estAdminPlateforme: true }), DATE);
    expect(adminEcole).toMatchObject({ autorisee: true, comptee: false });
    expect(adminPlateforme).toMatchObject({ autorisee: true, comptee: false });
    expect(repository.ecoles.size).toBe(0);
  });

  it('sans quota défini : aucune limite, mais la consommation est suivie', async () => {
    const { service, repository } = preparer({ quota: null });
    for (let i = 0; i < 5; i++) expect((await service.reserver(personne('awa'), DATE)).autorisee).toBe(true);
    expect(repository.ecoles.get('ecole|2026-12')?.questions).toBe(5);
  });

  it('mode blocage : la part de chacun est respectée, les autres ne sont pas touchés', async () => {
    const { service, emis } = preparer({ quota: 4, mode: ModeDepassement.BLOCAGE }, 2); // part = 2
    expect((await service.reserver(personne('awa'), DATE)).autorisee).toBe(true);
    expect((await service.reserver(personne('awa'), DATE)).autorisee).toBe(true);
    const refus = await service.reserver(personne('awa'), DATE);
    expect(refus).toMatchObject({ autorisee: false, comptee: false, codeRefus: 'quota_utilisateur' });
    expect(refus.motifRefus).toContain('1er janvier 2027');
    // Paul a toujours sa part
    expect((await service.reserver(personne('paul'), DATE)).autorisee).toBe(true);
    // Alerte « atteint » pour Awa, une seule fois
    const alertesAwa = emis.mock.calls.filter(
      ([nom, e]) => nom === 'quota.alerte' && (e as { utilisateurId: string }).utilisateurId === 'awa',
    );
    expect(alertesAwa).toHaveLength(1);
    expect(alertesAwa[0][1]).toMatchObject({ niveau: 'atteint', utilisees: 2, limite: 2 });
  });

  it('un nouvel arrivant reçoit la même part, sans dépasser le total de l’école', async () => {
    const { service, utilisateurs } = preparer({ quota: 4, mode: ModeDepassement.BLOCAGE }, 2); // part = 2
    for (const id of ['awa', 'awa', 'paul', 'paul']) await service.reserver(personne(id), DATE);
    // Part figée au début du mois : le décompte n'est pas refait
    expect(utilisateurs.compterComptesQuota).toHaveBeenCalledTimes(1);
    const nouveau = await service.reserver(personne('nouveau'), DATE);
    expect(nouveau).toMatchObject({ autorisee: false, codeRefus: 'quota_ecole' });
  });

  it('mode alerte : la question passe, comptée, avec un avertissement', async () => {
    const { service, repository } = preparer({ quota: 2, mode: ModeDepassement.ALERTE }, 2); // part = 1
    await service.reserver(personne('awa'), DATE);
    const depasse = await service.reserver(personne('awa'), DATE);
    expect(depasse).toMatchObject({ autorisee: true, comptee: true });
    expect(depasse.avertissement).toContain('dépassé');
    expect(repository.personnes.get('awa|2026-12')?.questions).toBe(2);
  });

  it('le quota modifié en cours de mois est pris en compte', async () => {
    const { service, parametresEcole } = preparer({ quota: 2, mode: ModeDepassement.BLOCAGE }, 2); // part = 1
    await service.reserver(personne('awa'), DATE);
    expect((await service.reserver(personne('awa'), DATE)).autorisee).toBe(false);
    parametresEcole.quota_questions_mois = 10; // part = 5
    expect((await service.reserver(personne('awa'), DATE)).autorisee).toBe(true);
  });

  it('annulation : la question est rendue', async () => {
    const { service, repository } = preparer({ quota: 10 });
    const r = await service.reserver(personne('awa'), DATE);
    await service.annuler(r);
    expect(repository.personnes.get('awa|2026-12')?.questions).toBe(0);
    expect(repository.ecoles.get('ecole|2026-12')?.questions).toBe(0);
  });

  it('état du quota pour l’application mobile', async () => {
    const { service } = preparer({ quota: 10, mode: ModeDepassement.BLOCAGE }, 2); // part = 5
    await service.reserver(personne('awa'), DATE);
    expect(await service.etat(personne('awa'), DATE)).toMatchObject({
      periode: '2026-12',
      exempte: false,
      illimite: false,
      questions_utilisees: 1,
      part: 5,
      restantes: 4,
      reinitialisation: '2027-01-01',
    });
    expect(await service.etat(personne('ap', { estAdminPlateforme: true }), DATE)).toMatchObject({ exempte: true });
  });
});
