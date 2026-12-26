import { NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConversationService, EvenementFlux } from './conversation.service';
import { ConversationRepository } from './conversation.repository';
import { StatutMessage } from './entities/statut-message.enum';
import { RechercheService, ResultatRecherche } from '../retrieval/recherche.service';
import { FacticeLlmClient } from '../generation/factice-llm.client';
import { ErreurLlm, LlmClient } from '../generation/llm.client';
import { REPONSE_AUCUN_ESPACE, REPONSE_PREUVE_INSUFFISANTE } from '../generation/prompt';
import { AccesCacheService } from '../cache/acces-cache.service';
import { QuotaService, Reservation } from '../quota/quota.service';
import { FileTraitementService } from '../../documents';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

const ESPACE = '11111111-1111-4111-8111-111111111111';
const perimetre = { utilisateurId: 'awa', ecoleRattachementId: 'ecole-a' } as PerimetreAppelant;

function resultatRecherche(statut: ResultatRecherche['statut'], nbPassages = 2): ResultatRecherche {
  return {
    statut,
    passages:
      statut === 'ok'
        ? Array.from({ length: nbPassages }, (_, i) => ({
            id: `p${i + 1}`,
            documentId: 'doc',
            versionId: 'v2',
            espaceId: ESPACE,
            titreDocument: 'Calendrier des examens',
            numeroVersion: 2,
            page: 3,
            zone: null,
            contenu: `Les épreuves de mathématiques ont lieu le lundi 14 mars. Passage ${i + 1}.`,
            similarite: 0.8,
            trouvePar: 'sens' as const,
          }))
        : [],
    reranker: 'aucun',
    nbCandidats: 2,
    nbEspacesInterroges: statut === 'aucun_espace' ? 0 : 1,
    espacesAccessibles: statut === 'aucun_espace' ? [] : [ESPACE],
    dureeMs: 5,
  };
}

function reservation(changements: Partial<Reservation> = {}): Reservation {
  return {
    autorisee: true,
    comptee: true,
    ecoleId: 'ecole-a',
    utilisateurId: 'awa',
    periode: '2026-12',
    avertissement: null,
    motifRefus: null,
    codeRefus: null,
    ...changements,
  };
}

function preparer(options: {
  recherche?: ResultatRecherche;
  llm?: LlmClient;
  historique?: { question: string; reponse: string }[];
  reservation?: Reservation;
}) {
  const messages = new Map<string, Record<string, unknown>>();
  const repository = {
    creerConversation: vi.fn(async (d) => ({ id: 'conv1', ...d })),
    trouverConversation: vi.fn(async (id: string) => (id === 'conv1' ? { id: 'conv1', ecole_id: 'ecole-a' } : null)),
    derniersEchanges: vi.fn(async () => options.historique ?? []),
    creerMessage: vi.fn(async (d) => {
      const m = { id: 'msg1', cree_a: new Date(), ...d };
      messages.set('msg1', m);
      return m;
    }),
    mettreAJourMessage: vi.fn(async (id: string, c: Record<string, unknown>) => {
      messages.set(id, { ...messages.get(id), ...c });
    }),
    toucherConversation: vi.fn(),
  };
  const recherche = { rechercher: vi.fn().mockResolvedValue(options.recherche ?? resultatRecherche('ok')) };
  const acces = { findAccessibleEspaceIds: vi.fn().mockResolvedValue([ESPACE]) };
  const llm = options.llm ?? new FacticeLlmClient();
  const evenements = new EventEmitter2();
  const fileTraitement = { resumesVersions: vi.fn().mockResolvedValue(new Map()) };
  const quota = {
    reserver: vi.fn().mockResolvedValue(options.reservation ?? reservation()),
    annuler: vi.fn(),
    signalerRefus: vi.fn(),
  };
  const service = new ConversationService(
    repository as unknown as ConversationRepository,
    recherche as unknown as RechercheService,
    acces as unknown as AccesCacheService,
    fileTraitement as unknown as FileTraitementService,
    llm,
    evenements,
    { get: () => undefined } as unknown as ConfigService,
    quota as unknown as QuotaService,
  );
  return { service, repository, recherche, messages, evenements, quota };
}

async function poser(service: ConversationService, question = 'Quand ont lieu les épreuves ?', conversationId?: string) {
  const recus: EvenementFlux[] = [];
  const contexte = await service.preparer(perimetre, question, conversationId);
  const message = await service.repondre(contexte, perimetre, question, (e) => recus.push(e));
  return { message, recus };
}

describe('Poser une question', () => {
  it('répond avec des citations vérifiées et enregistre tout le contexte', async () => {
    const { service, messages } = preparer({});
    const { message, recus } = await poser(service);

    expect(message.statut).toBe(StatutMessage.TERMINE);
    expect(message.reponse).toContain('[1]');
    expect(message.citations).toHaveLength(1);
    expect(message.citations[0]).toMatchObject({ numero: 1, version_id: 'v2', page: 3, disponible: true });

    const enregistre = messages.get('msg1')!;
    expect(enregistre.espaces_accessibles).toEqual([ESPACE]);
    expect(enregistre.passages).toHaveLength(2);
    expect(enregistre.modele).toBe('factice');
    expect(recus.map((e) => e.type)).toEqual(['debut', 'etape', 'etape', ...recus.slice(3, -1).map(() => 'jeton'), 'fin']);
  });

  it('sans espace accessible : réponse du serveur, sans appeler le modèle', async () => {
    const llm = new FacticeLlmClient();
    const flux = vi.spyOn(llm, 'genererFlux');
    const { service } = preparer({ recherche: resultatRecherche('aucun_espace'), llm });
    const { message } = await poser(service);
    expect(message.statut).toBe(StatutMessage.SANS_PREUVE);
    expect(message.reponse).toBe(REPONSE_AUCUN_ESPACE);
    expect(flux).not.toHaveBeenCalled();
  });

  it('rien de pertinent : formulation d’incertitude, sans modèle ni référence', async () => {
    const llm = new FacticeLlmClient();
    const flux = vi.spyOn(llm, 'genererFlux');
    const { service } = preparer({ recherche: resultatRecherche('preuve_insuffisante'), llm });
    const { message } = await poser(service);
    expect(message.reponse).toBe(REPONSE_PREUVE_INSUFFISANTE);
    expect(message.citations).toEqual([]);
    expect(flux).not.toHaveBeenCalled();
  });

  it('une référence inventée par le modèle n’atteint jamais l’utilisateur', async () => {
    const menteur: LlmClient = {
      modele: 'test',
      generer: vi.fn(),
      genererFlux: vi.fn(async (_r, surJeton) => {
        surJeton('Les épreuves ont lieu lundi [9].');
        return { texte: 'Les épreuves ont lieu lundi [9].', jetonsEntree: 1, jetonsSortie: 1, raisonFin: 'STOP' };
      }),
    };
    const { service } = preparer({ llm: menteur });
    const { message, recus } = await poser(service);
    expect(message.statut).toBe(StatutMessage.SANS_PREUVE);
    expect(message.reponse).toBe(REPONSE_PREUVE_INSUFFISANTE);
    expect(message.citations).toEqual([]);
    // L'événement « fin » porte la réponse validée, qui remplace le texte reçu en flux
    const fin = recus.find((e) => e.type === 'fin');
    expect(fin?.donnees).toMatchObject({ reponse: REPONSE_PREUVE_INSUFFISANTE });
  });

  it('modèle en panne : erreur claire, pas de réponse de remplacement', async () => {
    const enPanne: LlmClient = {
      modele: 'test',
      generer: vi.fn(),
      genererFlux: vi.fn().mockRejectedValue(new ErreurLlm('Modèle de langage : erreur 503.', true)),
    };
    const { service } = preparer({ llm: enPanne });
    const { message, recus } = await poser(service);
    expect(message.statut).toBe(StatutMessage.ERREUR);
    expect(message.reponse).toBeNull();
    expect(recus[recus.length - 1]?.type).toBe('erreur');
  });

  it('utilisateur parti en route : statut interrompu, texte reçu conservé', async () => {
    const controleur = new AbortController();
    const coupe: LlmClient = {
      modele: 'test',
      generer: vi.fn(),
      genererFlux: vi.fn(async (_r, surJeton) => {
        surJeton('Les épreuves ont ');
        controleur.abort();
        throw new ErreurLlm('Réponse interrompue.', false);
      }),
    };
    const { service, messages } = preparer({ llm: coupe });
    const contexte = await service.preparer(perimetre, 'question');
    const message = await service.repondre(contexte, perimetre, 'question', () => undefined, controleur.signal);
    expect(message.statut).toBe(StatutMessage.INTERROMPU);
    expect(message.incomplet).toBe(true);
    expect(messages.get('msg1')?.reponse).toBe('Les épreuves ont ');
  });

  it('reformule une question de suite pour la recherche', async () => {
    const llm = new FacticeLlmClient();
    const reformuler = vi.spyOn(llm, 'generer').mockResolvedValue({
      texte: 'Quand ont lieu les épreuves de français ?',
      jetonsEntree: null,
      jetonsSortie: null,
      raisonFin: 'STOP',
    });
    const { service, recherche } = preparer({
      llm,
      historique: [{ question: 'Quand ont lieu les épreuves de mathématiques ?', reponse: 'Lundi [1].' }],
    });
    await poser(service, 'Et celles de français ?', 'conv1');
    expect(reformuler).toHaveBeenCalledTimes(1);
    expect(recherche.rechercher).toHaveBeenCalledWith('awa', 'Quand ont lieu les épreuves de français ?');
  });

  it('ne reformule pas une question autonome (économie de jetons)', async () => {
    const llm = new FacticeLlmClient();
    const reformuler = vi.spyOn(llm, 'generer');
    const { service } = preparer({ llm, historique: [{ question: 'q', reponse: 'r [1]' }] });
    await poser(service, 'Quand ont lieu les épreuves de mathématiques en classe de 3e ?', 'conv1');
    expect(reformuler).not.toHaveBeenCalled();
  });

  it('refuse de poursuivre la conversation de quelqu’un d’autre', async () => {
    const { service } = preparer({});
    await expect(service.preparer(perimetre, 'question', 'conversation-inconnue')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});

describe('Quota pendant une question', () => {
  it('réservé juste avant le modèle ; jamais pour une question sans source', async () => {
    const { service, quota } = preparer({ recherche: resultatRecherche('preuve_insuffisante') });
    await poser(service);
    expect(quota.reserver).not.toHaveBeenCalled();

    const ok = preparer({});
    await poser(ok.service);
    expect(ok.quota.reserver).toHaveBeenCalledTimes(1);
    expect(ok.quota.annuler).not.toHaveBeenCalled();
  });

  it('quota atteint en mode blocage : refus clair, sans modèle, événement de refus', async () => {
    const llm = new FacticeLlmClient();
    const flux = vi.spyOn(llm, 'genererFlux');
    const refus = reservation({ autorisee: false, comptee: false, motifRefus: 'Quota atteint.', codeRefus: 'quota_utilisateur' });
    const { service, quota } = preparer({ llm, reservation: refus });
    const { message, recus } = await poser(service);
    expect(message.statut).toBe(StatutMessage.REFUSE_QUOTA);
    expect(message.reponse).toBe('Quota atteint.');
    expect(message.citations).toEqual([]);
    expect(flux).not.toHaveBeenCalled();
    expect(quota.signalerRefus).toHaveBeenCalledWith(refus, 'msg1');
    expect(recus[recus.length - 1]?.type).toBe('fin');
  });

  it('mode alerte : la question passe et l’avertissement est transmis', async () => {
    const { service } = preparer({ reservation: reservation({ avertissement: 'Vous avez dépassé votre quota.' }) });
    const { message } = await poser(service);
    expect(message.statut).toBe(StatutMessage.TERMINE);
    expect(message.avertissement).toBe('Vous avez dépassé votre quota.');
  });

  it('modèle en panne : la question est rendue (quota annulé)', async () => {
    const enPanne: LlmClient = {
      modele: 'test',
      generer: vi.fn(),
      genererFlux: vi.fn().mockRejectedValue(new ErreurLlm('erreur 503', true)),
    };
    const { service, quota } = preparer({ llm: enPanne });
    await poser(service);
    expect(quota.annuler).toHaveBeenCalledTimes(1);
  });

  it('personne partie : quota annulé seulement si aucun mot n’était parti', async () => {
    const coupe = (avecTexte: boolean): { llm: LlmClient; controleur: AbortController } => {
      const controleur = new AbortController();
      return {
        controleur,
        llm: {
          modele: 'test',
          generer: vi.fn(),
          genererFlux: vi.fn(async (_r, surJeton) => {
            if (avecTexte) surJeton('Les épreuves ');
            controleur.abort();
            throw new ErreurLlm('Réponse interrompue.', false);
          }),
        },
      };
    };
    for (const [avecTexte, annule] of [
      [false, true],
      [true, false],
    ] as const) {
      const { llm, controleur } = coupe(avecTexte);
      const { service, quota } = preparer({ llm });
      const contexte = await service.preparer(perimetre, 'question');
      await service.repondre(contexte, perimetre, 'question', () => undefined, controleur.signal);
      expect(quota.annuler).toHaveBeenCalledTimes(annule ? 1 : 0);
    }
  });
});
