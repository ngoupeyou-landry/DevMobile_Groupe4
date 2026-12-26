/**
 * API publique du module Affectations.
 *
 * Pour le Chat RAG : `AccesService.findAccessibleEspaceIds(utilisateurId)` donne la liste des
 * espaces à interroger, à appliquer comme filtre AVANT la recherche.
 */
export { AffectationsModule } from './affectations.module';
export { AffectationsService } from './affectations.service';
export type { DemandeAttribution } from './affectations.service';
export { AccesService } from './services/acces.service';
export {
  PROFIL_UTILISATEUR_PORT,
  ProfilUtilisateurPortRegistre,
} from './services/profil-utilisateur.port';
export type { ProfilUtilisateur, ProfilUtilisateurPort } from './services/profil-utilisateur.port';
export { StatutAffectation } from './entities/attribution.entity';
