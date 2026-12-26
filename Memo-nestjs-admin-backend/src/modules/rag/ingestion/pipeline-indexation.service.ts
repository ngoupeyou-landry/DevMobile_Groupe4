import { Inject, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EtapeTraitement, FileTraitementService, VersionReservee } from '../../documents';
import { ExtractionService } from './extraction.service';
import { detecterLangue, segmenter } from './segmentation';
import { ErreurDefinitive } from './erreurs';
import { EMBEDDING_PROVIDER, EmbeddingProvider, ErreurEmbeddings } from '../embeddings/embedding.provider';
import { PassageRepository } from '../indexation/passage.repository';
import { EVENEMENTS } from '../../../shared/events/noms-evenements';

/** Bilan d'une indexation réussie, pour les journaux. */
export interface BilanIndexation {
  pages: number;
  pagesOcr: number;
  passages: number;
  recuperable: boolean;
  dureeMs: number;
}

/**
 * Pipeline d'indexation d'UNE version (README RAG, 4.2), étapes 2 à 8 :
 * contrôle → extraction (+ OCR) → segmentation → vectorisation → écriture inactive →
 * activation atomique → annonce.
 *
 * Le RAG appelle Documents (FileTraitementService) ; Documents ne connaît pas le RAG.
 */
@Injectable()
export class PipelineIndexationService {
  private readonly logger = new Logger(PipelineIndexationService.name);

  constructor(
    private readonly fileTraitement: FileTraitementService,
    private readonly extraction: ExtractionService,
    private readonly passages: PassageRepository,
    @Inject(EMBEDDING_PROVIDER) private readonly embeddings: EmbeddingProvider,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async indexer(version: VersionReservee): Promise<BilanIndexation> {
    const debut = Date.now();

    // 2. Contrôle : lecture du fichier. L'antivirus (ClamAV) viendra s'insérer ici.
    const contenu = await this.fileTraitement.lireFichier(version.versionId);

    // 3. Extraction du texte (OCR des pages scannées et des images)
    await this.fileTraitement.marquerEtape(version.versionId, EtapeTraitement.OCR);
    const extrait = await this.extraction.extraire(contenu, version.typeMime);
    if (extrait.blocs.length === 0) {
      throw new ErreurDefinitive('Aucun texte n’a pu être extrait de ce fichier (image vide ou illisible ?).');
    }

    // 4. Segmentation en passages, avec page et zone
    await this.fileTraitement.marquerEtape(version.versionId, EtapeTraitement.SEGMENTATION);
    const segments = segmenter(extrait.blocs);
    if (segments.length === 0) {
      throw new ErreurDefinitive('Le texte extrait ne contient aucun passage exploitable.');
    }
    const langue = detecterLangue(segments.map((s) => s.texte).join(' ').slice(0, 20_000));

    // 5. Vectorisation, par lots
    await this.fileTraitement.marquerEtape(version.versionId, EtapeTraitement.INDEXATION);
    let vecteurs: number[][];
    try {
      vecteurs = await this.embeddings.vectoriserPassages(
        segments.map((s) => s.texte),
        version.titre,
      );
    } catch (err) {
      if (err instanceof ErreurEmbeddings && !err.temporaire) {
        throw new ErreurDefinitive(err.message);
      }
      throw err;
    }

    // 6. Écriture des passages INACTIFS (après suppression d'un éventuel essai précédent)
    await this.passages.supprimerVersion(version.versionId);
    await this.passages.inserer(
      segments.map((s, i) => ({
        documentId: version.documentId,
        versionId: version.versionId,
        espaceId: version.espaceId,
        ecoleId: version.ecoleId,
        contenu: s.texte,
        embedding: vecteurs[i],
        page: s.page,
        zone: s.zone,
        position: s.position,
        langue,
      })),
    );

    // 7. Activation atomique : relit l'état ACTUEL du document (il a pu être déplacé, dépublié ou
    //    supprimé pendant le traitement), puis bascule les passages et le statut en une transaction.
    const etat = await this.fileTraitement.trouverVersion(version.versionId);
    if (!etat) throw new ErreurDefinitive('Le document a disparu pendant le traitement.');
    const recuperable = etat.publie && !etat.supprime;
    await this.passages.transaction(async (manager) => {
      if (etat.espaceId !== version.espaceId) {
        await manager.query(`UPDATE rag.passages SET espace_id = $2 WHERE version_id = $1`, [
          version.versionId,
          etat.espaceId,
        ]);
      }
      await this.passages.activerVersion(version.documentId, version.versionId, recuperable, manager);
      await this.fileTraitement.marquerDisponible(version.versionId, manager);
    });

    // 8. Annonce (la base reste la source de vérité si personne n'écoute)
    this.eventEmitter.emit(EVENEMENTS.DOCUMENT_INDEXE, {
      documentId: version.documentId,
      versionId: version.versionId,
      espaceId: etat.espaceId,
      ecoleId: etat.ecoleId,
      passages: segments.length,
    });

    return {
      pages: extrait.nbPages,
      pagesOcr: extrait.pagesOcr,
      passages: segments.length,
      recuperable,
      dureeMs: Date.now() - debut,
    };
  }
}
