import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SignalementsService, fusionnerSources } from './signalements.service';
import { SignalementRepository } from './signalement.repository';
import { MotifSignalement, Signalement, StatutSignalement } from './entities/signalement.entity';
import { ConversationService, ContexteMessageSignale, StatutMessage } from '../rag';
import { FileTraitementService } from '../documents';
import { UtilisateursService } from '../utilisateurs';
import { PerimetreAppelant } from '../../shared/acces/perimetre';

const citation = (numero: number, versionId = 'v1') => ({
  numero,
  passage_id: `p${numero}`,
  document_id: 'd1',
  version_id: versionId,
  espace_id: 'e1',
  titre_document: 'Calendrier',
  numero_version: 2,
  page: 3,
  zone: null,
  extrait: `Passage ${numero}`,
  trouve_par: 'sens',
});

function contexte(changements: Partial<ContexteMessageSignale> = {}): ContexteMessageSignale {
  return {
    message_id: 'm1',
    conversation_id: 'c1',
    ecole_id: 'ecole-a',
    question: 'Quand ont lieu les épreuves ?',
    question_recherche: null,
    reponse: 'Lundi [1].',
    statut: StatutMessage.TERMINE,
    modele: 'gemini',
    reranker: 'aucun',
    passages: [citation(1), citation(2, 'v-supprimee')],
    citations: [citation(1)],
    repondu_a: new Date('2026-12-01T10:00:00Z'),
    ...changements,
  };
}

function perimetre(changements: Partial<PerimetreAppelant> = {}): PerimetreAppelant {
  return {
    utilisateurId: 'awa',
    ecoleRattachementId: 'ecole-a',
    estAdminPlateforme: false,
    ecolesAdministrees: [],
    permissions: [],
    permissionsParEcole: {},
    ...changements,
  };
}

function preparer(options: { contexte?: ContexteMessageSignale | null; existant?: Signalement | null } = {}) {
  const stockes = new Map<string, Signalement>();
  const repository = {
    trouverParMessage: vi.fn().mockResolvedValue(options.existant ?? null),
    creer: vi.fn(async (d: Partial<Signalement>) => {
      const s = { id: 's1', cree_a: new Date(), traite_a: null, traite_par: null, note_traitement: null, ...d } as Signalement;
      stockes.set(s.id, s);
      return s;
    }),
    trouver: vi.fn(async (id: string) => stockes.get(id) ?? null),
    mettreAJour: vi.fn(async (id: string, c: Partial<Signalement>) => {
      stockes.set(id, Object.assign(new Signalement(), stockes.get(id), c));
    }),
    lister: vi.fn().mockResolvedValue([[], 0]),
    statistiques: vi.fn().mockResolvedValue({ total: 3, nouveau: 2, traite: 1 }),
  };
  const conversations = {
    lireMessageSignale: vi.fn().mockResolvedValue(options.contexte === undefined ? contexte() : options.contexte),
  };
  const fileTraitement = {
    resumesVersions: vi.fn().mockResolvedValue(
      new Map([
        ['v1', { supprime: false, publie: true }],
        ['v-supprimee', { supprime: true, publie: true }],
      ]),
    ),
  };
  const utilisateurs = { resumesParIds: vi.fn().mockResolvedValue(new Map()) };
  const evenements = new EventEmitter2();
  const emis = vi.spyOn(evenements, 'emit');
  const service = new SignalementsService(
    repository as unknown as SignalementRepository,
    conversations as unknown as ConversationService,
    fileTraitement as unknown as FileTraitementService,
    utilisateurs as unknown as UtilisateursService,
    evenements,
  );
  return { service, repository, emis, stockes };
}

describe('Signaler une réponse (mobile)', () => {
  it('copie le contexte fourni par le RAG et l’annonce (audit)', async () => {
    const { service, repository, emis } = preparer();
    const s = await service.creer(perimetre(), { message_id: 'm1', motif: MotifSignalement.REPONSE_FAUSSE, commentaire: 'Date fausse' });
    expect(s).toMatchObject({ statut: 'nouveau', motif: 'reponse_fausse' });
    expect(repository.creer).toHaveBeenCalledWith(
      expect.objectContaining({ ecole_id: 'ecole-a', utilisateur_id: 'awa', contexte: expect.objectContaining({ question: 'Quand ont lieu les épreuves ?' }) }),
    );
    expect(emis).toHaveBeenCalledWith('signalement.cree', expect.objectContaining({ signalementId: 's1', auteurId: 'awa' }));
  });

  it('la réponse de quelqu’un d’autre : 404', async () => {
    const { service } = preparer({ contexte: null });
    await expect(service.creer(perimetre(), { message_id: 'm1', motif: MotifSignalement.AUTRE })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('une réponse en erreur ou refusée par le quota ne se signale pas', async () => {
    const { service } = preparer({ contexte: contexte({ statut: StatutMessage.REFUSE_QUOTA }) });
    await expect(service.creer(perimetre(), { message_id: 'm1', motif: MotifSignalement.AUTRE })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('une seule fois par réponse', async () => {
    const { service } = preparer({ existant: { id: 'deja' } as Signalement });
    await expect(service.creer(perimetre(), { message_id: 'm1', motif: MotifSignalement.AUTRE })).rejects.toBeInstanceOf(ConflictException);
  });
});

describe('Superviser les signalements (portail)', () => {
  const adminA = perimetre({ utilisateurId: 'ae', ecolesAdministrees: ['ecole-a'] });
  const adminB = perimetre({ utilisateurId: 'ae-b', ecolesAdministrees: ['ecole-b'] });

  it('un administrateur d’école ne voit que son école ; un simple utilisateur rien', async () => {
    const { service, repository } = preparer();
    await service.lister({ page: 1, limit: 20 }, adminA);
    expect(repository.lister).toHaveBeenCalledWith(expect.objectContaining({ ecoleIds: ['ecole-a'] }));
    await expect(service.lister({ page: 1, limit: 20 }, perimetre())).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('détail : sources lues par l’IA, citées en tête, avec leur état ACTUEL', async () => {
    const { service } = preparer();
    await service.creer(perimetre(), { message_id: 'm1', motif: MotifSignalement.SOURCE_INCORRECTE });
    const detail = await service.trouver('s1', adminA);
    expect(detail.sources.map((s) => [s.passage_id, s.citee, s.etat_actuel])).toEqual([
      ['p1', true, 'disponible'],
      ['p2', false, 'supprime'],
    ]);
    expect(detail.reponse).toBe('Lundi [1].');
  });

  it('le signalement d’une autre école : 404', async () => {
    const { service } = preparer();
    await service.creer(perimetre(), { message_id: 'm1', motif: MotifSignalement.AUTRE });
    await expect(service.trouver('s1', adminB)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('traiter : statut, note, auteur du traitement, et annonce pour l’audit', async () => {
    const { service, emis, stockes } = preparer();
    await service.creer(perimetre(), { message_id: 'm1', motif: MotifSignalement.DOCUMENT_PERIME });
    await service.traiter('s1', { statut: StatutSignalement.TRAITE, note: 'Nouvelle version déposée' }, adminA);
    expect(stockes.get('s1')).toMatchObject({ statut: 'traite', traite_par: 'ae', note_traitement: 'Nouvelle version déposée' });
    expect(stockes.get('s1')?.traite_a).toBeInstanceOf(Date);
    expect(emis).toHaveBeenCalledWith(
      'signalement.traite',
      expect.objectContaining({ statut: 'traite', ancienStatut: 'nouveau', auteurId: 'ae' }),
    );
  });

  it('rouvrir un signalement efface la date de traitement', async () => {
    const { service, stockes } = preparer();
    await service.creer(perimetre(), { message_id: 'm1', motif: MotifSignalement.AUTRE });
    await service.traiter('s1', { statut: StatutSignalement.REJETE }, adminA);
    await service.traiter('s1', { statut: StatutSignalement.EN_COURS }, adminA);
    expect(stockes.get('s1')).toMatchObject({ statut: 'en_cours', traite_a: null, traite_par: null });
  });
});

describe('Sources d’un signalement', () => {
  it('sans passages conservés, les citations servent de sources', () => {
    expect(fusionnerSources([], [citation(1)] as never).map((s) => s.citee)).toEqual([true]);
  });
});
