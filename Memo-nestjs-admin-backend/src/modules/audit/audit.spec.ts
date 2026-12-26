import { ForbiddenException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { calculerEmpreinte, jsonStable, normaliserDetails } from './empreinte';
import { AuditService } from './audit.service';
import { AuditRepository, NouvelleEntreeAudit } from './audit.repository';
import { AuditLectureService } from './audit-lecture.service';
import { AuditEventsListener } from './listeners/audit-events.listener';
import { CategorieAudit, EntreeAudit, ResultatAudit } from './entities/entree-audit.entity';
import { libelleAction } from './catalogue';
import { UtilisateursService } from '../utilisateurs';
import { PerimetreAppelant } from '../../shared/acces/perimetre';

/** Construit une chaîne d'entrées valide, comme le ferait le dépôt. */
function chaine(nb: number): EntreeAudit[] {
  const entrees: EntreeAudit[] = [];
  let precedente: string | null = null;
  for (let i = 1; i <= nb; i++) {
    const contenu = {
      cree_a: new Date(Date.UTC(2026, 11, 7, 10, i)),
      action: 'utilisateur.cree',
      categorie: CategorieAudit.UTILISATEURS,
      resultat: ResultatAudit.SUCCES,
      auteur_id: 'admin',
      ecole_id: 'ecole',
      cible_type: 'utilisateur',
      cible_id: `u${i}`,
      details: normaliserDetails({ hors_domaine: false, b: 1, a: 2 }),
    };
    const empreinte = calculerEmpreinte(contenu, precedente);
    entrees.push({ id: String(i), ...contenu, empreinte_precedente: precedente, empreinte } as EntreeAudit);
    precedente = empreinte;
  }
  return entrees;
}

function perimetre(changements: Partial<PerimetreAppelant> = {}): PerimetreAppelant {
  return {
    utilisateurId: 'moi',
    ecoleRattachementId: 'ecole-a',
    estAdminPlateforme: false,
    ecolesAdministrees: [],
    permissions: [],
    permissionsParEcole: {},
    ...changements,
  };
}

function lecture(entrees: EntreeAudit[]) {
  const repository = {
    lister: vi.fn().mockResolvedValue([entrees, entrees.length]),
    lot: vi.fn(async (apresId: string, taille: number) =>
      entrees.filter((e) => Number(e.id) > Number(apresId)).slice(0, taille),
    ),
  };
  const utilisateurs = {
    resumesParIds: vi.fn().mockResolvedValue(new Map([['admin', { nom_complet: 'Awa Admin', email: 'awa@ecole.cm' }]])),
  };
  const service = new AuditLectureService(
    repository as unknown as AuditRepository,
    utilisateurs as unknown as UtilisateursService,
  );
  return { service, repository };
}

describe('Empreintes du journal', () => {
  it('JSON canonique : l’ordre des clés ne change pas l’empreinte (jsonb les réordonne)', () => {
    expect(jsonStable({ b: 1, a: { d: 2, c: [3, { f: 4, e: 5 }] } })).toBe(jsonStable({ a: { c: [3, { e: 5, f: 4 }], d: 2 }, b: 1 }));
  });

  it('chaque empreinte dépend de la précédente', () => {
    const [premiere] = chaine(1);
    expect(calculerEmpreinte(premiere, null)).not.toBe(calculerEmpreinte(premiere, 'a'.repeat(64)));
  });
});

describe('Vérification de l’intégrité', () => {
  const admin = perimetre({ estAdminPlateforme: true });

  it('une chaîne intacte est valide', async () => {
    const { service } = lecture(chaine(5));
    expect(await service.verifier(admin)).toMatchObject({ valide: true, nb_entrees: 5, premiere_rupture: null });
  });

  it('une entrée modifiée directement en base est détectée', async () => {
    const entrees = chaine(5);
    entrees[2] = Object.assign(new EntreeAudit(), entrees[2], { auteur_id: 'quelqu-un-d-autre' });
    const { service } = lecture(entrees);
    expect(await service.verifier(admin)).toMatchObject({ valide: false, premiere_rupture: '3' });
  });

  it('une entrée supprimée est détectée (la suivante ne se rattache plus)', async () => {
    const entrees = chaine(5);
    entrees.splice(1, 1);
    const { service } = lecture(entrees);
    expect(await service.verifier(admin)).toMatchObject({ valide: false, premiere_rupture: '3' });
  });

  it('réservée à l’administrateur de plateforme', async () => {
    const { service } = lecture([]);
    await expect(service.verifier(perimetre({ ecolesAdministrees: ['ecole-a'] }))).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('Consultation du journal', () => {
  it('un administrateur d’école ne lit que son école', async () => {
    const { service, repository } = lecture(chaine(1));
    const page = await service.lister({ page: 1, limit: 20 }, perimetre({ ecolesAdministrees: ['ecole-a'] }));
    expect(repository.lister).toHaveBeenCalledWith(expect.objectContaining({ ecoleIds: ['ecole-a'] }));
    expect(page.data[0]).toMatchObject({ libelle: 'Compte créé', auteur: { nom_complet: 'Awa Admin' } });
  });

  it('l’administrateur de plateforme lit tout', async () => {
    const { service, repository } = lecture([]);
    await service.lister({ page: 1, limit: 20 }, perimetre({ estAdminPlateforme: true }));
    expect(repository.lister).toHaveBeenCalledWith(expect.objectContaining({ ecoleIds: null }));
  });

  it('refusé à qui n’administre rien', async () => {
    const { service } = lecture([]);
    await expect(service.lister({ page: 1, limit: 20 }, perimetre())).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('Écriture du journal', () => {
  it('tracer ne fait jamais échouer l’action tracée', async () => {
    const service = new AuditService({ ajouter: vi.fn().mockRejectedValue(new Error('base indisponible')) } as unknown as AuditRepository);
    await expect(service.enregistrer({ action: 'x', categorie: CategorieAudit.ROLES })).resolves.toBeUndefined();
  });

  it('les événements des modules deviennent des entrées, avec école et auteur', async () => {
    const enregistrees: NouvelleEntreeAudit[] = [];
    const audit = { enregistrer: vi.fn(async (e: NouvelleEntreeAudit) => void enregistrees.push(e)) };
    const listener = new AuditEventsListener(audit as unknown as AuditService);

    await listener.affectation({ utilisateurId: 'awa', action: 'attribution_creee', auteurId: 'admin', ecoleId: 'ecole' });
    await listener.questionRefusee({ messageId: 'm', utilisateurId: 'awa', ecoleId: 'ecole', periode: '2026-12', motif: 'quota_utilisateur' });
    await listener.ecoleSuspendue({ ecole: { id: 'ecole', nom: 'Lycée' }, auteurId: 'ap', motif: 'Impayé' });

    expect(enregistrees[0]).toMatchObject({ action: 'affectation.attribution_creee', ecoleId: 'ecole', auteurId: 'admin', cibleId: 'awa' });
    expect(enregistrees[1]).toMatchObject({ categorie: CategorieAudit.QUOTA, resultat: ResultatAudit.REFUS });
    expect(enregistrees[2]).toMatchObject({ action: 'ecole.suspendue', details: { motif: 'Impayé' } });
    expect(libelleAction('affectation.attribution_creee')).toBe('Rôle attribué');
  });

  it('les écouteurs sont branchés sur le bus d’événements', async () => {
    const audit = { enregistrer: vi.fn() };
    const bus = new EventEmitter2();
    const listener = new AuditEventsListener(audit as unknown as AuditService);
    bus.on('signalement.cree', (e) => listener.signalementCree(e));
    bus.emit('signalement.cree', { signalementId: 's', ecoleId: 'e', messageId: 'm', motif: 'autre', auteurId: 'awa', statut: 'nouveau' });
    await new Promise((r) => setImmediate(r));
    expect(audit.enregistrer).toHaveBeenCalledWith(expect.objectContaining({ categorie: CategorieAudit.SIGNALEMENTS, cibleId: 's' }));
  });
});
