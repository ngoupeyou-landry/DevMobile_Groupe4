import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SyncService } from './sync.service';
import { ConversationService, MessageVue, documentsRequis } from '../conversation/conversation.service';
import { ConversationRepository } from '../conversation/conversation.repository';
import { StatutMessage } from '../conversation/entities/statut-message.enum';
import { PassageRepository } from '../indexation/passage.repository';
import { FacticeLlmClient } from '../generation/factice-llm.client';
import { AccesCacheService } from '../cache/acces-cache.service';
import { QuotaService } from '../quota/quota.service';
import { RechercheService } from '../retrieval/recherche.service';
import { AccesService } from '../../affectations';
import { FileTraitementService } from '../../documents';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

const perimetre = { utilisateurId: 'awa', ecoleRattachementId: 'ecole' } as PerimetreAppelant;

function vue(id: string, statut = StatutMessage.TERMINE): MessageVue {
  return { id, statut, erreur: statut === StatutMessage.ERREUR ? 'Modèle indisponible' : null } as MessageVue;
}

function preparerFile(reponses: Record<string, StatutMessage>, deja: Record<string, MessageVue> = {}) {
  const conversations = {
    messageParIdClient: vi.fn(async (_u: string, idClient: string) => deja[idClient] ?? null),
    preparerHorsLigne: vi.fn(async (_p, question: string, idClient: string, conversationId?: string) => {
      if (conversationId === 'conversation-d-un-autre') throw new NotFoundException();
      return { idClient, question };
    }),
    repondre: vi.fn(async (contexte: { idClient: string }) => vue(`m-${contexte.idClient}`, reponses[contexte.idClient])),
    libererIdClient: vi.fn(),
  };
  const service = new SyncService(
    conversations as unknown as ConversationService,
    {} as PassageRepository,
    {} as AccesService,
    {} as FileTraitementService,
  );
  return { service, conversations };
}

describe('Questions posées hors ligne', () => {
  it('traitées dans l’ordre de saisie', async () => {
    const { service, conversations } = preparerFile({});
    await service.traiterFile(perimetre, [
      { id_client: 'b', question: 'q2', pose_a: '2026-12-06T10:05:00Z' },
      { id_client: 'a', question: 'q1', pose_a: '2026-12-06T10:00:00Z' },
    ]);
    expect(conversations.repondre.mock.calls.map(([c]) => (c as { idClient: string }).idClient)).toEqual(['a', 'b']);
  });

  it('un renvoi de la même file ne traite ni ne compte rien deux fois', async () => {
    const { service, conversations } = preparerFile({}, { a: vue('m-a') });
    const [r] = await service.traiterFile(perimetre, [{ id_client: 'a', question: 'q' }]);
    expect(r).toMatchObject({ statut_traitement: 'deja_traitee', message: { id: 'm-a' } });
    expect(conversations.repondre).not.toHaveBeenCalled();
  });

  it('refus de quota : traité (et donc annoncé), jamais perdu en silence', async () => {
    const { service } = preparerFile({ a: StatutMessage.REFUSE_QUOTA });
    const [r] = await service.traiterFile(perimetre, [{ id_client: 'a', question: 'q' }]);
    expect(r.statut_traitement).toBe('traitee');
    expect(r.message?.statut).toBe(StatutMessage.REFUSE_QUOTA);
  });

  it('modèle en panne : la question reste à renvoyer, les suivantes ne sont pas tentées', async () => {
    const { service, conversations } = preparerFile({ a: StatutMessage.ERREUR });
    const r = await service.traiterFile(perimetre, [
      { id_client: 'a', question: 'q1' },
      { id_client: 'b', question: 'q2' },
    ]);
    expect(r.map((x) => x.statut_traitement)).toEqual(['a_reessayer', 'a_reessayer']);
    expect(conversations.libererIdClient).toHaveBeenCalledWith('m-a');
    expect(conversations.repondre).toHaveBeenCalledTimes(1);
  });

  it('conversation d’une autre personne : rejetée', async () => {
    const { service } = preparerFile({});
    const [r] = await service.traiterFile(perimetre, [
      { id_client: 'a', question: 'q', conversation_id: 'conversation-d-un-autre' },
    ]);
    expect(r.statut_traitement).toBe('rejetee');
  });
});

describe('Texte d’un document pour la recherche hors ligne', () => {
  function preparerPassages(version: Record<string, unknown> | null) {
    const passages = { passagesDeVersion: vi.fn().mockResolvedValue([{ id: 'p1', contenu: 'Texte' }]) };
    const service = new SyncService(
      {} as ConversationService,
      passages as unknown as PassageRepository,
      { findAccessibleEspaceIds: vi.fn().mockResolvedValue(['e1']) } as unknown as AccesService,
      { trouverVersion: vi.fn().mockResolvedValue(version) } as unknown as FileTraitementService,
    );
    return { service, passages };
  }
  const version = { versionId: 'v1', documentId: 'd1', espaceId: 'e1', supprime: false, publie: true };

  it('renvoie les passages d’un document accessible', async () => {
    const { service } = preparerPassages(version);
    expect(await service.passagesHorsLigne('awa', 'v1')).toMatchObject({ document_id: 'd1', passages: [{ id: 'p1' }] });
  });

  it('inaccessible, supprimé ou dépublié : 404, sans lire les passages', async () => {
    for (const v of [{ ...version, espaceId: 'e2' }, { ...version, supprime: true }, { ...version, publie: false }, null]) {
      const { service, passages } = preparerPassages(v);
      await expect(service.passagesHorsLigne('awa', 'v1')).rejects.toBeInstanceOf(NotFoundException);
      expect(passages.passagesDeVersion).not.toHaveBeenCalled();
    }
  });
});

describe('Synchronisation de l’historique', () => {
  function preparerHistorique(conversations: Record<string, unknown>[], messages: Record<string, unknown>[]) {
    const repository = {
      conversationsModifiees: vi.fn().mockResolvedValue(conversations),
      messagesModifies: vi.fn().mockResolvedValue(messages),
      trouverConversationBrute: vi.fn().mockResolvedValue(null),
      creerConversationAvecId: vi.fn(async (d) => ({ ...d })),
    };
    const service = new ConversationService(
      repository as unknown as ConversationRepository,
      {} as RechercheService,
      { findAccessibleEspaceIds: vi.fn().mockResolvedValue(['e1']) } as unknown as AccesCacheService,
      { resumesVersions: vi.fn().mockResolvedValue(new Map([['v1', { supprime: false, publie: true }]])) } as unknown as FileTraitementService,
      new FacticeLlmClient(),
      new EventEmitter2(),
      { get: () => undefined } as unknown as ConfigService,
      {} as QuotaService,
    );
    return { service, repository };
  }

  const citation = {
    numero: 1,
    passage_id: 'p1',
    document_id: 'd1',
    version_id: 'v1',
    espace_id: 'e1',
    titre_document: 'Doc',
    numero_version: 1,
    page: 1,
    zone: null,
    extrait: 'Texte',
    trouve_par: 'sens',
  };

  it('conversations supprimées signalées ; messages avec documents requis et sources vérifiées', async () => {
    const date = new Date('2026-12-06T10:00:00Z');
    const { service, repository } = preparerHistorique(
      [
        { id: 'c1', titre: 'Examens', cree_a: date, mis_a_jour_a: date, supprime_a: null },
        { id: 'c2', titre: 'Ancienne', cree_a: date, mis_a_jour_a: date, supprime_a: date },
      ],
      [{ id: 'm1', conversation_id: 'c1', statut: StatutMessage.TERMINE, citations: [citation, { ...citation, numero: 2 }] }],
    );
    const r = await service.synchroniser('awa', '2026-12-01T00:00:00Z');
    expect(r.conversations.map((c) => [c.id, c.supprimee])).toEqual([
      ['c1', false],
      ['c2', true],
    ]);
    // Les messages d'une conversation supprimée ne sont pas demandés
    expect(repository.messagesModifies).toHaveBeenCalledWith(['c1'], new Date('2026-12-01T00:00:00Z'));
    expect(r.messages[0].documents_requis).toEqual([{ document_id: 'd1', version_id: 'v1' }]);
    expect(r.messages[0].citations[0].disponible).toBe(true);
    expect(r.encore).toBe(false);
  });

  it('conversation commencée hors ligne : créée avec l’identifiant de l’appareil', async () => {
    const { service, repository } = preparerHistorique([], []);
    const contexte = await service.preparerHorsLigne(perimetre, 'Quand ?', 'id-client', 'conv-appareil', '2026-12-06T09:00:00Z');
    expect(repository.creerConversationAvecId).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'conv-appareil', utilisateur_id: 'awa' }),
    );
    expect(contexte).toMatchObject({ idClient: 'id-client', poseHorsLigneA: '2026-12-06T09:00:00Z', nouvelle: true });
  });

  it('documents requis : chaque document et version une seule fois', () => {
    expect(documentsRequis([citation, { ...citation, numero: 2 }, { ...citation, version_id: 'v2' }] as never)).toEqual([
      { document_id: 'd1', version_id: 'v1' },
      { document_id: 'd1', version_id: 'v2' },
    ]);
  });
});
