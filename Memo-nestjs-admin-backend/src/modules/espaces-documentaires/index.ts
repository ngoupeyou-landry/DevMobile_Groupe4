/**
 * API publique du module Espaces documentaires.
 *
 * Seuls le module, le service (et son type `ResumeEspace`), les énumérations et les événements
 * sont exposés : les autres modules n'accèdent jamais directement aux tables ni aux DTO internes.
 */
export { EspacesDocumentairesModule } from './espaces-documentaires.module';
export { EspacesDocumentairesService } from './espaces-documentaires.service';
export type { ResumeEspace } from './espaces-documentaires.service';
export { StatutEspace, RoleSystemeEspace } from './entities/espace.entity';
export { EspaceCreeEvent } from './events/espace-cree.event';
export { EspaceModifieEvent } from './events/espace-modifie.event';
export { EspaceDeplaceEvent } from './events/espace-deplace.event';
export { EspaceDesactiveEvent } from './events/espace-desactive.event';
export { EspaceReactiveEvent } from './events/espace-reactive.event';
export { EspaceSupprimeEvent } from './events/espace-supprime.event';
