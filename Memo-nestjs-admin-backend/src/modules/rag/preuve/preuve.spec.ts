import { NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
import { PreuveService } from './preuve.service';
import { PassageRepository } from '../indexation/passage.repository';
import { RechercheService } from '../retrieval/recherche.service';
import { RechercheRepository } from '../retrieval/recherche.repository';
import { RerankerAucun } from '../retrieval/reranker';
import { EmbeddingProvider } from '../embeddings/embedding.provider';
import { ConversationService } from '../conversation/conversation.service';
import { ConversationRepository } from '../conversation/conversation.repository';
import { StatutMessage } from '../conversation/entities/statut-message.enum';
import { FacticeLlmClient } from '../generation/factice-llm.client';
import { AccesService } from '../../affectations';
import { AccesCacheService } from '../cache/acces-cache.service';
import { RagCacheService } from '../cache/rag-cache.service';
import { QuotaService } from '../quota/quota.service';
import { FileTraitementService } from '../../documents';

const ESPACE_3A = '11111111-1111-4111-8111-111111111111';
const ESPACE_3B = '22222222-2222-4222-8222-222222222222';

const passage = {
  id: 'p1',
  documentId: 'doc1',
  versionId: 'v2',
  espaceId: ESPACE_3A,
  page: 3,
  zone: { x: 0.1, y: 0.2, largeur: 0.5, hauteur: 0.1 },
  contenu: 'Les épreuves de mathématiques ont lieu le lundi 14 mars.',
  actif: false,
};

function version(changements: Record<string, unknown> = {}) {
  return {
    versionId: 'v2',
    documentId: 'doc1',
    numero: 2,
    titre: 'Calendrier des examens',
    nomFichier: 'calendrier.pdf',
    espaceId: ESPACE_3A,
    ecoleId: 'ecole',
    supprime: false,
    publie: true,
    typeMime: 'application/pdf',
    estVersionCourante: false,
    ...changements,
  };
}

function preparerPreuve(options: { espaces?: string[]; version?: ReturnType<typeof version> | null; passage?: typeof passage | null }) {
  const passages = { trouver: vi.fn().mockResolvedValue(options.passage === undefined ? passage : options.passage) };
  const acces = { findAccessibleEspaceIds: vi.fn().mockResolvedValue(options.espaces ?? [ESPACE_3A]) };
  const fileTraitement = {
    trouverVersion: vi.fn().mockResolvedValue(options.version === undefined ? version() : options.version),
    signerUrl: vi.fn().mockResolvedValue('https://stockage/url-signee'),
  };
  const evenements = new EventEmitter2();
  const emis = vi.spyOn(evenements, 'emit');
  const service = new PreuveService(
    passages as unknown as PassageRepository,
    acces as unknown as AccesService,
    fileTraitement as unknown as FileTraitementService,
    evenements,
  );
  return { service, fileTraitement, emis };
}

describe('Ouvrir la preuve d’une citation', () => {
  it('renvoie la version UTILISÉE par la réponse, sa page, sa zone, son extrait et une URL courte', async () => {
    const { service, fileTraitement } = preparerPreuve({});
    const preuve = await service.ouvrir('p1', 'awa');
    expect(preuve).toMatchObject({
      disponible: true,
      raison: null,
      titre_document: 'Calendrier des examens',
      numero_version: 2,
      version_courante: false,
      type_mime: 'application/pdf',
      page: 3,
      zone: passage.zone,
      extrait: passage.contenu,
      url: 'https://stockage/url-signee',
      expire_dans: 300,
    });
    expect(fileTraitement.signerUrl).toHaveBeenCalledWith('v2', 300);
  });

  it('droit retiré : « source non disponible », AUCUNE URL signée ni extrait', async () => {
    const { service, fileTraitement, emis } = preparerPreuve({ espaces: [ESPACE_3B] });
    const preuve = await service.ouvrir('p1', 'awa');
    expect(preuve).toMatchObject({ disponible: false, raison: 'acces_retire', extrait: null, url: null, page: null });
    expect(fileTraitement.signerUrl).not.toHaveBeenCalled();
    expect(emis).toHaveBeenCalledWith('citation.refusee', expect.objectContaining({ raison: 'acces_retire' }));
  });

  it('document supprimé ou dépublié depuis : source non disponible', async () => {
    const supprime = preparerPreuve({ version: version({ supprime: true }) });
    expect((await supprime.service.ouvrir('p1', 'awa')).raison).toBe('document_supprime');
    const depublie = preparerPreuve({ version: version({ publie: false }) });
    expect((await depublie.service.ouvrir('p1', 'awa')).raison).toBe('document_non_publie');
    expect(depublie.fileTraitement.signerUrl).not.toHaveBeenCalled();
  });

  it('citation inconnue : 404', async () => {
    const { service } = preparerPreuve({ passage: null });
    await expect(service.ouvrir('inconnu', 'awa')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('Recherche directe : les filtres ne font que réduire', () => {
  function preparerRecherche(espacesAccessibles: string[], documents: string[] | null = null) {
    const acces = { findAccessibleEspaceIds: vi.fn().mockResolvedValue(espacesAccessibles) };
    const repository = { rechercher: vi.fn().mockResolvedValue([]) };
    const fileTraitement = {
      documentsCorrespondants: vi.fn().mockResolvedValue(documents ?? []),
      resumesVersions: vi.fn().mockResolvedValue(new Map()),
    };
    const embeddings = { modele: 't', vectoriserPassages: vi.fn(), vectoriserQuestion: vi.fn().mockResolvedValue([0.1]) };
    const service = new RechercheService(
      acces as unknown as AccesCacheService,
      repository as unknown as RechercheRepository,
      fileTraitement as unknown as FileTraitementService,
      embeddings as unknown as EmbeddingProvider,
      new RerankerAucun(),
      { get: () => undefined } as unknown as ConfigService,
      new RagCacheService({ get: () => 'memoire' } as unknown as ConfigService),
    );
    return { service, repository, fileTraitement };
  }

  it('un espace demandé mais non accessible n’est jamais interrogé', async () => {
    const { service, repository } = preparerRecherche([ESPACE_3A]);
    await service.rechercher('awa', 'question', 8, { espaceIds: [ESPACE_3A, ESPACE_3B] });
    expect(repository.rechercher).toHaveBeenCalledWith(expect.objectContaining({ espacesAccessibles: [ESPACE_3A] }));
  });

  it('demander uniquement un espace interdit ne donne rien, sans requête', async () => {
    const { service, repository } = preparerRecherche([ESPACE_3A]);
    const r = await service.rechercher('awa', 'question', 8, { espaceIds: [ESPACE_3B] });
    expect(r.statut).toBe('preuve_insuffisante');
    expect(repository.rechercher).not.toHaveBeenCalled();
  });

  it('les filtres de métadonnées sont cherchés DANS les espaces accessibles, puis appliqués à la requête', async () => {
    const { service, repository, fileTraitement } = preparerRecherche([ESPACE_3A], ['doc1']);
    await service.rechercher('awa', 'question', 8, { tags: ['examens'], auteur: 'Direction' });
    expect(fileTraitement.documentsCorrespondants).toHaveBeenCalledWith(
      expect.objectContaining({ espaceIds: [ESPACE_3A], tags: ['examens'], auteur: 'Direction' }),
    );
    expect(repository.rechercher).toHaveBeenCalledWith(expect.objectContaining({ documentIds: ['doc1'] }));
  });

  it('aucun document ne correspond aux filtres : rien, sans requête', async () => {
    const { service, repository } = preparerRecherche([ESPACE_3A], []);
    const r = await service.rechercher('awa', 'question', 8, { tags: ['inexistant'] });
    expect(r.statut).toBe('preuve_insuffisante');
    expect(repository.rechercher).not.toHaveBeenCalled();
  });
});

describe('Historique : sources devenues indisponibles', () => {
  it('marque la citation non disponible et masque son extrait si le document est supprimé ou le droit retiré', async () => {
    const citation = (versionId: string, espaceId: string) => ({
      numero: 1,
      passage_id: `p-${versionId}`,
      document_id: 'doc',
      version_id: versionId,
      espace_id: espaceId,
      titre_document: 'Doc',
      numero_version: 1,
      page: 1,
      zone: null,
      extrait: 'Texte',
      trouve_par: 'sens',
    });
    const messages = [
      { id: 'm1', conversation_id: 'c1', question: 'q', reponse: 'r [1]', statut: StatutMessage.TERMINE, citations: [citation('ok', ESPACE_3A)] },
      { id: 'm2', conversation_id: 'c1', question: 'q', reponse: 'r [1]', statut: StatutMessage.TERMINE, citations: [citation('supprime', ESPACE_3A)] },
      { id: 'm3', conversation_id: 'c1', question: 'q', reponse: 'r [1]', statut: StatutMessage.TERMINE, citations: [citation('ok', ESPACE_3B)] },
    ];
    const repository = {
      trouverConversation: vi.fn().mockResolvedValue({ id: 'c1', titre: 't' }),
      messagesDe: vi.fn().mockResolvedValue(messages),
    };
    const fileTraitement = {
      resumesVersions: vi.fn().mockResolvedValue(
        new Map([
          ['ok', { supprime: false, publie: true }],
          ['supprime', { supprime: true, publie: true }],
        ]),
      ),
    };
    const service = new ConversationService(
      repository as unknown as ConversationRepository,
      {} as RechercheService,
      { findAccessibleEspaceIds: vi.fn().mockResolvedValue([ESPACE_3A]) } as unknown as AccesCacheService,
      fileTraitement as unknown as FileTraitementService,
      new FacticeLlmClient(),
      new EventEmitter2(),
      { get: () => undefined } as unknown as ConfigService,
      {} as QuotaService,
    );

    const conversation = await service.trouverConversation('c1', 'awa');
    const [ok, supprime, droitRetire] = conversation.messages.map((m) => m.citations[0]);
    expect(ok).toMatchObject({ disponible: true, extrait: 'Texte' });
    expect(supprime).toMatchObject({ disponible: false, extrait: null, titre_document: 'Doc' });
    expect(droitRetire).toMatchObject({ disponible: false, extrait: null });
    // La réponse elle-même reste dans l'historique
    expect(conversation.messages.every((m) => m.reponse === 'r [1]')).toBe(true);
  });
});
