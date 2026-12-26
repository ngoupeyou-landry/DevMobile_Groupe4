import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EcoleRef } from '../entities/ecole-ref.entity';
import { Espace, StatutEspace, RoleSystemeEspace } from '../entities/espace.entity';
import { EspaceCreeEvent } from '../events/espace-cree.event';

@Injectable()
export class EcoleEventsListener {
  private readonly logger = new Logger(EcoleEventsListener.name);

  constructor(
    @InjectRepository(EcoleRef)
    private readonly ecoleRefRepository: Repository<EcoleRef>,
    @InjectRepository(Espace)
    private readonly espaceRepository: Repository<Espace>,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  @OnEvent('ecole.creee')
  async handleEcoleCreee(event: any): Promise<void> {
    try {
      const ecole = event?.ecole || event;
      if (!ecole?.id) return;

      // 1. Enregistrement / mise à jour du représentant local de l'école
      await this.ecoleRefRepository.save({
        id: ecole.id,
        nom: ecole.nom,
        statut: ecole.statut ?? 'active',
      });
      this.logger.log(`Représentant local école synchronisé dans espaces_documentaires (id=${ecole.id})`);

      // 2. Création automatique des deux espaces système :
      // - Espace 'public' (racine)
      // - Espace 'ecole' (enfant de l'espace public)
      let publicSpace = await this.espaceRepository.findOne({
        where: { ecole_id: ecole.id, role_systeme: RoleSystemeEspace.PUBLIC },
      });

      if (!publicSpace) {
        publicSpace = this.espaceRepository.create({
          ecole_id: ecole.id,
          parent_id: null,
          role_systeme: RoleSystemeEspace.PUBLIC,
          nom: `Public ${ecole.nom}`,
          description: 'Espace documentaire public partagé avec les parents et invités',
          statut: StatutEspace.ACTIF,
          confidentialite: 'public',
        });
        publicSpace = await this.espaceRepository.save(publicSpace);
        this.logger.log(`Espace système public créé automatiquement pour l'école ${ecole.nom}`);
        // Le module Rôles crée le rôle « Parent/invité » de l'école à la réception de cet événement
        this.eventEmitter.emit(EspaceCreeEvent.EVENT_NAME, new EspaceCreeEvent(publicSpace, event?.auteurId));
      }

      let ecoleSpace = await this.espaceRepository.findOne({
        where: { ecole_id: ecole.id, role_systeme: RoleSystemeEspace.ECOLE },
      });

      if (!ecoleSpace) {
        ecoleSpace = this.espaceRepository.create({
          ecole_id: ecole.id,
          parent_id: publicSpace.id,
          role_systeme: RoleSystemeEspace.ECOLE,
          nom: ecole.nom,
          description: 'Espace documentaire principal de l’établissement',
          statut: StatutEspace.ACTIF,
          confidentialite: 'interne',
        });
        ecoleSpace = await this.espaceRepository.save(ecoleSpace);
        this.logger.log(`Espace système école créé automatiquement pour l'école ${ecole.nom}`);
        this.eventEmitter.emit(EspaceCreeEvent.EVENT_NAME, new EspaceCreeEvent(ecoleSpace, event?.auteurId));
      }
    } catch (err: any) {
      this.logger.error(`Erreur création espaces système pour école: ${err?.message}`);
    }
  }

  @OnEvent('ecole.modifiee')
  async handleEcoleModifiee(event: any): Promise<void> {
    try {
      const ecole = event?.ecole || event;
      if (!ecole?.id) return;

      await this.ecoleRefRepository.save({
        id: ecole.id,
        nom: ecole.nom,
        statut: ecole.statut ?? 'active',
      });
      this.logger.log(`Représentant local école mis à jour dans espaces_documentaires (id=${ecole.id})`);
    } catch (err: any) {
      this.logger.error(`Erreur mise à jour école dans espaces_documentaires: ${err?.message}`);
    }
  }

  @OnEvent('ecole.desactivee')
  @OnEvent('ecole.suspendue')
  async handleEcoleDesactivee(event: any): Promise<void> {
    try {
      const ecole = event?.ecole || event;
      if (!ecole?.id) return;

      await this.ecoleRefRepository.update(ecole.id, { statut: 'desactivee' });
      this.logger.log(`Statut école désactivée synchronisé dans espaces_documentaires (id=${ecole.id})`);
    } catch (err: any) {
      this.logger.error(`Erreur désactivation école dans espaces_documentaires: ${err?.message}`);
    }
  }

  @OnEvent('ecole.reactivee')
  async handleEcoleReactivee(event: any): Promise<void> {
    try {
      const ecole = event?.ecole || event;
      if (!ecole?.id) return;

      await this.ecoleRefRepository.update(ecole.id, { statut: 'active' });
      this.logger.log(`Statut école réactivée synchronisé dans espaces_documentaires (id=${ecole.id})`);
    } catch (err: any) {
      this.logger.error(`Erreur réactivation école dans espaces_documentaires: ${err?.message}`);
    }
  }
}

