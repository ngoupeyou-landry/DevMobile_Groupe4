import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Attribution } from './entities/attribution.entity';
import { Affectation } from './entities/affectation.entity';
import { AffectationRepository } from './repositories/affectation.repository';
import { ProfilUtilisateurPortRegistre } from './services/profil-utilisateur.port';
import { AccesService } from './services/acces.service';
import { AffectationsService } from './affectations.service';
import { AffectationsController } from './controllers/affectations.controller';
import { AffectationsEventsListener } from './listeners/affectations-events.listener';
import { RolesModule } from '../roles';
import { EspacesDocumentairesModule } from '../espaces-documentaires';
import { RESOLVEUR_PERIMETRE } from '../../shared/acces/perimetre';

/**
 * Module « Affectations » : les droits réels (utilisateur ↔ espace ↔ permission).
 *
 * - implémente USAGE_ROLE_PORT (défini par Rôles) ;
 * - définit PROFIL_UTILISATEUR_PORT (implémenté par Utilisateurs) ;
 * - fournit le résolveur de périmètre utilisé par le garde global d'autorisation.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Attribution, Affectation]), RolesModule, EspacesDocumentairesModule],
  controllers: [AffectationsController],
  providers: [
    AffectationRepository,
    ProfilUtilisateurPortRegistre,
    AffectationsService,
    AccesService,
    AffectationsEventsListener,
    { provide: RESOLVEUR_PERIMETRE, useExisting: AccesService },
  ],
  exports: [AffectationsService, AccesService, ProfilUtilisateurPortRegistre, RESOLVEUR_PERIMETRE],
})
export class AffectationsModule {}
