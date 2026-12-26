/**
 * API publique du module Documents.
 *
 * Pour le Worker du RAG : `FileTraitementService` (réserver la prochaine version, lire le fichier,
 * marquer l'étape, marquer disponible ou en erreur, signer une URL après vérification des droits).
 */
export { DocumentsModule } from './documents.module';
export { DocumentsService } from './documents.service';
export { FileTraitementService, TENTATIVES_MAX } from './services/file-traitement.service';
export type { VersionReservee } from './repositories/document.repository';
export {
  StatutPublication,
  StatutTraitement,
  EtapeTraitement,
} from './entities/statuts-document.enum';
