import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DocumentRef } from '../entities/document-ref.entity';
import { EVENEMENTS, EvenementDocument } from '../../../shared/events/noms-evenements';

/**
 * Représentant local des documents dans le schéma `espaces_documentaires`.
 *
 * Il sert à deux règles du module Espaces, sans jamais lire les tables de Documents :
 * - un espace qui contient des documents ne peut pas être supprimé ;
 * - les statistiques (nombre de documents, taille) affichées par le portail.
 */
@Injectable()
export class DocumentEventsListener {
  private readonly logger = new Logger(DocumentEventsListener.name);

  constructor(
    @InjectRepository(DocumentRef)
    private readonly documentRefRepository: Repository<DocumentRef>,
  ) {}

  @OnEvent(EVENEMENTS.DOCUMENT_DEPOSE, { async: true })
  @OnEvent(EVENEMENTS.DOCUMENT_VERSION_REMPLACEE, { async: true })
  @OnEvent(EVENEMENTS.DOCUMENT_MODIFIE, { async: true })
  @OnEvent(EVENEMENTS.DOCUMENT_DEPLACE, { async: true })
  async surDocumentEnregistre(event: EvenementDocument): Promise<void> {
    try {
      if (!event?.documentId || !event.espaceId) return;
      const existant = await this.documentRefRepository.findOne({ where: { id: event.documentId } });
      await this.documentRefRepository.save({
        id: event.documentId,
        espace_id: event.espaceId,
        nom: event.titre,
        taille_octets: event.tailleOctets ?? existant?.taille_octets ?? 0,
      });
    } catch (err: any) {
      this.logger.error(`Synchronisation de documents_ref impossible : ${err?.message}`);
    }
  }

  @OnEvent(EVENEMENTS.DOCUMENT_SUPPRIME, { async: true })
  async surDocumentSupprime(event: EvenementDocument): Promise<void> {
    try {
      if (!event?.documentId) return;
      await this.documentRefRepository.delete({ id: event.documentId });
    } catch (err: any) {
      this.logger.error(`Suppression dans documents_ref impossible : ${err?.message}`);
    }
  }
}
