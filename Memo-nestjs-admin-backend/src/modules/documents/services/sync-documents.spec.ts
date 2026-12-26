import { SyncDocumentsService, raisonSuppression } from './sync-documents.service';
import { DocumentRepository } from '../repositories/document.repository';
import { FileTraitementService } from './file-traitement.service';
import { AccesService } from '../../affectations';
import { DocumentEntity } from '../entities/document.entity';
import { DocumentVersion } from '../entities/document-version.entity';
import { StatutPublication } from '../entities/statuts-document.enum';

const E1 = 'e1';
const E2 = 'e2';

function document(id: string, changements: Partial<DocumentEntity> = {}): DocumentEntity {
  return {
    id,
    espace_id: E1,
    titre: `Doc ${id}`,
    description: null,
    auteur: null,
    date_document: null,
    tags: [],
    statut_publication: StatutPublication.PUBLIE,
    supprime_a: null,
    mis_a_jour_a: new Date('2026-12-01T00:00:00Z'),
    ...changements,
  } as DocumentEntity;
}

function version(id: string, taille = 100): DocumentVersion {
  return { id, numero: 1, nom_fichier: 'f.pdf', type_mime: 'application/pdf', taille_octets: taille, empreinte_sha256: 'x' } as DocumentVersion;
}

function preparer(options: {
  accessibles?: string[];
  disponibles?: { document: DocumentEntity; version: DocumentVersion }[];
  connus?: DocumentEntity[];
}) {
  const repository = {
    documentsHorsLigne: vi.fn().mockResolvedValue(options.disponibles ?? []),
    documentsParIds: vi.fn().mockResolvedValue(options.connus ?? []),
  };
  const acces = { findAccessibleEspaceIds: vi.fn().mockResolvedValue(options.accessibles ?? [E1]) };
  const fileTraitement = {
    trouverVersion: vi.fn(),
    signerUrl: vi.fn().mockResolvedValue('https://stockage/url'),
  };
  const service = new SyncDocumentsService(
    repository as unknown as DocumentRepository,
    fileTraitement as unknown as FileTraitementService,
    acces as unknown as AccesService,
  );
  return { service, repository, fileTraitement };
}

describe('Synchronisation des documents hors ligne', () => {
  it('un espace demandé mais plus accessible n’est jamais lu, et l’appareil est prévenu', async () => {
    const { service, repository } = preparer({ accessibles: [E1] });
    const r = await service.synchroniser('awa', { espace_ids: [E1, E2] });
    expect(repository.documentsHorsLigne).toHaveBeenCalledWith([E1]);
    expect(r.espaces_synchronises).toEqual([E1]);
    expect(r.espaces_retires).toEqual([E2]);
  });

  it('nouveau, nouvelle version, métadonnées modifiées : chacun dans sa liste', async () => {
    const { service } = preparer({
      disponibles: [
        { document: document('nouveau'), version: version('v1', 300) },
        { document: document('remplace'), version: version('v2', 200) },
        { document: document('renomme', { mis_a_jour_a: new Date('2026-12-10T00:00:00Z') }), version: version('v3') },
        { document: document('inchange'), version: version('v4') },
      ],
    });
    const r = await service.synchroniser('awa', {
      espace_ids: [E1],
      curseur: '2026-12-05T00:00:00Z',
      documents_locaux: [
        { document_id: 'remplace', version_id: 'ancienne' },
        { document_id: 'renomme', version_id: 'v3' },
        { document_id: 'inchange', version_id: 'v4' },
      ],
    });
    expect(r.a_telecharger.map((d) => [d.document_id, d.raison])).toEqual([
      ['nouveau', 'nouveau'],
      ['remplace', 'nouvelle_version'],
    ]);
    expect(r.taille_a_telecharger).toBe(500);
    expect(r.a_mettre_a_jour.map((d) => d.document_id)).toEqual(['renomme']);
    expect(r.a_supprimer).toEqual([]);
  });

  it('les documents devenus inaccessibles sont à effacer, avec leur raison', async () => {
    const { service } = preparer({
      accessibles: [E1],
      connus: [
        document('droit', { espace_id: E2 }),
        document('supprime', { supprime_a: new Date() }),
        document('depublie', { statut_publication: StatutPublication.BROUILLON }),
      ],
    });
    const r = await service.synchroniser('awa', {
      espace_ids: [E1],
      documents_locaux: ['droit', 'supprime', 'depublie', 'inconnu'].map((id) => ({ document_id: id, version_id: 'v' })),
    });
    expect(Object.fromEntries(r.a_supprimer.map((d) => [d.document_id, d.raison]))).toEqual({
      droit: 'acces_retire',
      supprime: 'supprime',
      depublie: 'depublie',
      inconnu: 'supprime',
    });
  });

  it('un document d’un espace inaccessible ne révèle pas son état', () => {
    const supprimeAilleurs = document('x', { espace_id: E2, supprime_a: new Date() });
    expect(raisonSuppression(supprimeAilleurs, new Set([E1]), new Set([E1]))).toBe('acces_retire');
    expect(raisonSuppression(document('y'), new Set([E1]), new Set())).toBe('espace_non_selectionne');
  });

  it('téléchargement : URL signée seulement après vérification des droits, version par version', async () => {
    const { service, fileTraitement } = preparer({ accessibles: [E1] });
    fileTraitement.trouverVersion.mockImplementation(async (id: string) =>
      ({
        ok: { espaceId: E1, supprime: false, publie: true },
        ailleurs: { espaceId: E2, supprime: false, publie: true },
        depublie: { espaceId: E1, supprime: false, publie: false },
      })[id] ?? null,
    );
    const r = await service.telechargements('awa', ['ok', 'ailleurs', 'depublie', 'inconnu']);
    expect(r.map((t) => [t.version_id, t.refus])).toEqual([
      ['ok', null],
      ['ailleurs', 'acces_retire'],
      ['depublie', 'depublie'],
      ['inconnu', 'introuvable'],
    ]);
    expect(r[0]).toMatchObject({ url: 'https://stockage/url', expire_dans: 300 });
    expect(fileTraitement.signerUrl).toHaveBeenCalledTimes(1);
  });
});
