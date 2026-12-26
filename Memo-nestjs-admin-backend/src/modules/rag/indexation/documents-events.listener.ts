import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { FileTraitementService } from '../../documents';
import { PassageRepository } from './passage.repository';
import { EVENEMENTS, EvenementDocument } from '../../../shared/events/noms-evenements';

/**
 * Le RAG RÉAGIT aux changements des documents, il n'initie rien (README RAG, 7.2) :
 * - supprimé ou dépublié → ses passages ne sont plus récupérables, dès la question suivante ;
 * - republié → les passages de sa version active redeviennent récupérables ;
 * - déplacé → la copie de l'espace sur ses passages suit (le filtre des droits en dépend).
 *
 * Les événements sont émis juste après la validation de l'opération dans Documents.
 */
@Injectable()
export class DocumentsEventsListener {
  private readonly logger = new Logger(DocumentsEventsListener.name);

  constructor(
    private readonly passages: PassageRepository,
    private readonly fileTraitement: FileTraitementService,
  ) {}

  @OnEvent(EVENEMENTS.DOCUMENT_SUPPRIME, { async: true })
  @OnEvent(EVENEMENTS.DOCUMENT_DEPUBLIE, { async: true })
  async surRetrait(event: EvenementDocument): Promise<void> {
    await this.executer('retrait des passages', () =>
      this.passages.changerRecuperabilite(event.documentId, null, false),
    );
  }

  @OnEvent(EVENEMENTS.DOCUMENT_PUBLIE, { async: true })
  async surPublication(event: EvenementDocument): Promise<void> {
    await this.executer('republication des passages', async () => {
      const versionActive = await this.fileTraitement.versionActiveDe(event.documentId);
      await this.passages.changerRecuperabilite(event.documentId, versionActive, true);
    });
  }

  @OnEvent(EVENEMENTS.DOCUMENT_DEPLACE, { async: true })
  async surDeplacement(event: EvenementDocument): Promise<void> {
    await this.executer('déplacement des passages', () =>
      this.passages.changerEspace(event.documentId, event.espaceId),
    );
  }

  private async executer(libelle: string, travail: () => Promise<void>): Promise<void> {
    try {
      await travail();
    } catch (err: any) {
      this.logger.error(`Échec : ${libelle} — ${err?.message}`);
    }
  }
}
