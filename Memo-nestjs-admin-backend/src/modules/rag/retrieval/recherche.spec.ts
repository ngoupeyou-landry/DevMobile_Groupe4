import { ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { RechercheService } from './recherche.service';
import { CandidatPassage, RechercheRepository } from './recherche.repository';
import { Reranker, RerankerAucun, RerankerProtege } from './reranker';
import { EmbeddingProvider, ErreurEmbeddings } from '../embeddings/embedding.provider';
import { AccesCacheService } from '../cache/acces-cache.service';
import { RagCacheService } from '../cache/rag-cache.service';
import { FileTraitementService } from '../../documents';

const ESPACE_3A = '11111111-1111-4111-8111-111111111111';
const ESPACE_3B = '22222222-2222-4222-8222-222222222222';

function candidat(id: string, changements: Partial<CandidatPassage> = {}): CandidatPassage {
  return {
    id,
    documentId: `doc-${id}`,
    versionId: `ver-${id}`,
    espaceId: ESPACE_3A,
    page: 3,
    zone: null,
    contenu: `Passage ${id}`,
    similarite: 0.8,
    rangVecteur: 1,
    rangMots: null,
    scoreRrf: 0.02,
    ...changements,
  };
}

function preparer(options: {
  espaces?: string[];
  candidats?: CandidatPassage[];
  embeddings?: Partial<EmbeddingProvider>;
  reranker?: Reranker;
}) {
  const acces = { findAccessibleEspaceIds: vi.fn().mockResolvedValue(options.espaces ?? [ESPACE_3A]) };
  const repository = { rechercher: vi.fn().mockResolvedValue(options.candidats ?? []) };
  const fileTraitement = {
    resumesVersions: vi.fn().mockImplementation(async (ids: string[]) =>
      new Map(ids.map((id) => [id, { titre: `Titre ${id}`, numero: 2, nomFichier: 'f.pdf', documentId: 'd' }])),
    ),
  };
  const embeddings = {
    modele: 'test',
    vectoriserPassages: vi.fn(),
    vectoriserQuestion: vi.fn().mockResolvedValue([0.1, 0.2]),
    ...options.embeddings,
  };
  const config = { get: (cle: string) => ({ RAG_SEUIL_SIMILARITE: 0.55, RAG_PASSAGES_PROMPT: 8 })[cle] };
  const service = new RechercheService(
    acces as unknown as AccesCacheService,
    repository as unknown as RechercheRepository,
    fileTraitement as unknown as FileTraitementService,
    embeddings as unknown as EmbeddingProvider,
    options.reranker ?? new RerankerAucun(),
    config as unknown as ConfigService,
    new RagCacheService({ get: () => 'memoire' } as unknown as ConfigService),
  );
  return { service, acces, repository, embeddings };
}

describe('Recherche filtrée par les droits', () => {
  it('sans espace accessible : ni vecteur, ni requête (court-circuit)', async () => {
    const { service, repository, embeddings } = preparer({ espaces: [] });
    const r = await service.rechercher('u1', 'Quand ont lieu les épreuves ?');
    expect(r.statut).toBe('aucun_espace');
    expect(r.passages).toEqual([]);
    expect(embeddings.vectoriserQuestion).not.toHaveBeenCalled();
    expect(repository.rechercher).not.toHaveBeenCalled();
  });

  it('transmet À LA REQUÊTE exactement la liste calculée par Affectations', async () => {
    const { service, acces, repository } = preparer({ espaces: [ESPACE_3A], candidats: [candidat('a')] });
    await service.rechercher('awa', 'épreuves de mathématiques');
    expect(acces.findAccessibleEspaceIds).toHaveBeenCalledWith('awa');
    expect(repository.rechercher).toHaveBeenCalledWith(
      expect.objectContaining({ espacesAccessibles: [ESPACE_3A] }),
    );
  });

  it('dit « preuve insuffisante » quand rien n’est assez pertinent', async () => {
    const { service } = preparer({ candidats: [candidat('a', { similarite: 0.3 })] });
    const r = await service.rechercher('u1', 'question hors sujet');
    expect(r.statut).toBe('preuve_insuffisante');
    expect(r.passages).toEqual([]);
  });

  it('garde un passage peu proche par le sens s’il contient les mots de la question', async () => {
    const { service } = preparer({ candidats: [candidat('a', { similarite: 0.3, rangMots: 1 })] });
    const r = await service.rechercher('u1', 'code 4C-12');
    expect(r.statut).toBe('ok');
    expect(r.passages[0].trouvePar).toBe('sens_et_mots');
  });

  it('limite le nombre de passages et ajoute le titre du document', async () => {
    const candidats = Array.from({ length: 12 }, (_, i) => candidat(`p${i}`));
    const { service } = preparer({ candidats });
    const r = await service.rechercher('u1', 'question');
    expect(r.passages).toHaveLength(8);
    expect(r.passages[0]).toMatchObject({ id: 'p0', titreDocument: 'Titre ver-p0', numeroVersion: 2, page: 3 });
  });

  it('refuse clairement si le service d’embeddings est indisponible, sans repli silencieux', async () => {
    const { service } = preparer({
      embeddings: { vectoriserQuestion: vi.fn().mockRejectedValue(new ErreurEmbeddings('quota', true)) },
    });
    await expect(service.rechercher('u1', 'question')).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('Requête SQL de la recherche hybride', () => {
  it('applique le filtre des espaces dans chaque branche, en paramètre', async () => {
    const requetes: { sql: string; params?: unknown[] }[] = [];
    const manager = {
      query: vi.fn(async (sql: string, params?: unknown[]) => {
        requetes.push({ sql, params });
        return [];
      }),
    };
    const dataSource = {
      query: vi.fn().mockResolvedValue([{ extversion: '0.8.0' }]),
      transaction: vi.fn(async (travail: (m: typeof manager) => Promise<unknown>) => travail(manager)),
    };
    const repository = new RechercheRepository(dataSource as unknown as DataSource);

    await repository.rechercher({
      vecteurQuestion: [0.1, 0.2],
      texteQuestion: "'; DROP TABLE rag.passages; --",
      espacesAccessibles: [ESPACE_3A],
      kVecteur: 40,
      kMots: 40,
      kFinal: 20,
    });

    const recherche = requetes.find((r) => r.sql.includes('WITH vec AS'))!;
    // Branche « sens », branche « mots » et jointure finale : trois fois le même filtre
    expect(recherche.sql.match(/espace_id = ANY\(\$2::uuid\[\]\)/g)).toHaveLength(3);
    expect(recherche.sql.match(/p\.actif/g)?.length).toBeGreaterThanOrEqual(3);
    expect(recherche.params?.[1]).toEqual([ESPACE_3A]);
    // La question n'est jamais insérée dans le texte SQL
    expect(recherche.sql).not.toContain('DROP TABLE');
    expect(recherche.sql).not.toContain(ESPACE_3B);
    // Réglage pgvector ≥ 0.8 : balayage itératif pour les filtres sélectifs
    expect(requetes.some((r) => r.sql.includes('hnsw.iterative_scan'))).toBe(true);
  });

  it('ne lance aucune requête sans espace accessible', async () => {
    const dataSource = { query: vi.fn(), transaction: vi.fn() };
    const repository = new RechercheRepository(dataSource as unknown as DataSource);
    const r = await repository.rechercher({
      vecteurQuestion: [0.1],
      texteQuestion: 'x',
      espacesAccessibles: [],
      kVecteur: 40,
      kMots: 40,
      kFinal: 20,
    });
    expect(r).toEqual([]);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });
});

describe('Reranker protégé', () => {
  const candidats = [
    { id: 'a', texte: 'A' },
    { id: 'b', texte: 'B' },
    { id: 'c', texte: 'C' },
  ];
  const fauxReranker = (reclasser: Reranker['reclasser']): Reranker => ({ nom: 'gemini', reclasser });

  it('« aucun » garde l’ordre RRF sans appel', async () => {
    const r = await new RerankerProtege(new RerankerAucun(), 1000).reclasser('q', candidats);
    expect(r).toEqual({ ordre: ['a', 'b', 'c'], mode: 'aucun' });
  });

  it('applique le classement du reranker', async () => {
    const r = await new RerankerProtege(fauxReranker(async () => ['c', 'a', 'b']), 1000).reclasser('q', candidats);
    expect(r).toEqual({ ordre: ['c', 'a', 'b'], mode: 'gemini' });
  });

  it('en cas d’erreur, garde l’ordre RRF : la question n’échoue jamais', async () => {
    const r = await new RerankerProtege(fauxReranker(async () => Promise.reject(new Error('quota'))), 1000).reclasser(
      'q',
      candidats,
    );
    expect(r).toEqual({ ordre: ['a', 'b', 'c'], mode: 'echec' });
  });

  it('abandonne après le délai maximal', async () => {
    const lent = fauxReranker(() => new Promise((ok) => setTimeout(() => ok(['c']), 500)));
    const r = await new RerankerProtege(lent, 20).reclasser('q', candidats);
    expect(r.mode).toBe('echec');
    expect(r.ordre).toEqual(['a', 'b', 'c']);
  });

  it('ignore les identifiants inventés et complète avec les oubliés', async () => {
    const r = await new RerankerProtege(fauxReranker(async () => ['z', 'b', 'b', 'inconnu']), 1000).reclasser(
      'q',
      candidats,
    );
    expect(r.ordre).toEqual(['b', 'a', 'c']);
  });

  it('coupe le reranker 5 minutes après 3 échecs de suite', async () => {
    let maintenant = 0;
    const appel = vi.fn().mockRejectedValue(new Error('panne'));
    const protege = new RerankerProtege(fauxReranker(appel), 1000, () => maintenant);
    for (let i = 0; i < 3; i++) await protege.reclasser('q', candidats);
    expect(appel).toHaveBeenCalledTimes(3);

    const coupe = await protege.reclasser('q', candidats);
    expect(coupe.mode).toBe('coupe');
    expect(appel).toHaveBeenCalledTimes(3);

    maintenant = 5 * 60_000 + 1;
    await protege.reclasser('q', candidats);
    expect(appel).toHaveBeenCalledTimes(4);
  });
});
