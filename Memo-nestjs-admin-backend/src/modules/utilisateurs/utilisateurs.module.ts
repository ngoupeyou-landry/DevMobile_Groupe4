import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Utilisateur } from './entities/utilisateur.entity';
import { EcoleRef } from './entities/ecole-ref.entity';
import { UtilisateurRepository } from './repositories/utilisateur.repository';
import { UtilisateursService } from './utilisateurs.service';
import { UtilisateursController } from './controllers/utilisateurs.controller';
import { ProfilUtilisateurAdapter } from './services/profil-utilisateur.adapter';
import { EcoleEventsListener } from './listeners/ecole-events.listener';
import { AffectationsModule } from '../affectations';
import { RolesModule } from '../roles';

/**
 * Module « Utilisateurs » : la personne et l'état de son compte. Il ne porte aucun droit :
 * à la création d'un compte, il appelle Affectations pour matérialiser le rôle choisi.
 */
@Module({
  imports: [TypeOrmModule.forFeature([Utilisateur, EcoleRef]), AffectationsModule, RolesModule],
  controllers: [UtilisateursController],
  providers: [UtilisateurRepository, UtilisateursService, ProfilUtilisateurAdapter, EcoleEventsListener],
  exports: [UtilisateursService],
})
export class UtilisateursModule {}
