/**
 * API publique du module RAG.
 * - RagModule : chargé par l'API.
 * - RagIngestionModule : chargé par le Worker uniquement (indexation des documents).
 */
export { RagModule } from './rag.module';
export { RagIngestionModule } from './ingestion/rag-ingestion.module';
export { DIMENSION_EMBEDDING } from './rag.constants';
// Pour le module Signalements : lecture du contexte d'un message (le RAG ne l'appelle jamais)
export { ConversationService } from './conversation/conversation.service';
export type { ContexteMessageSignale } from './conversation/conversation.service';
export { StatutMessage } from './conversation/entities/statut-message.enum';
export type { PassageConserve } from './conversation/entities/statut-message.enum';
