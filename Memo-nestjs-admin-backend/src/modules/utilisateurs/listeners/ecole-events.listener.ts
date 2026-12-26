import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EcoleRef } from '../entities/ecole-ref.entity';

@Injectable()
export class EcoleEventsListener {
  private readonly logger = new Logger(EcoleEventsListener.name);

  constructor(
    @InjectRepository(EcoleRef)
    private readonly ecoleRefRepository: Repository<EcoleRef>,
  ) {}

  @OnEvent('ecole.creee')
  @OnEvent('ecole.modifiee')
  async handleEcoleCreeOuModifiee(event: any): Promise<void> {
    try {
      const ecole = event?.ecole || event;
      if (!ecole?.id) return;

      await this.ecoleRefRepository.save({
        id: ecole.id,
        nom: ecole.nom,
        domaine_google: ecole.domaine_google ?? null,
        statut: ecole.statut ?? 'active',
      });
      this.logger.log(`Représentant local école synchronisé (id=${ecole.id}, nom=${ecole.nom})`);
    } catch (err: any) {
      this.logger.error(`Erreur synchronisation ecole_ref: ${err?.message}`);
    }
  }

  @OnEvent('ecole.statut_modifie')
  @OnEvent('ecole.suspendue')
  @OnEvent('ecole.desactivee')
  @OnEvent('ecole.reactivee')
  async handleEcoleStatutModifie(event: any): Promise<void> {
    try {
      const ecole = event?.ecole || event;
      if (!ecole?.id) return;

      const statut = ecole.statut || (event.statut ?? 'active');
      await this.ecoleRefRepository.update(ecole.id, {
        statut,
      });
      this.logger.log(`Statut du représentant local école mis à jour (id=${ecole.id}, statut=${statut})`);
    } catch (err: any) {
      this.logger.error(`Erreur mise à jour statut ecole_ref: ${err?.message}`);
    }
  }
}
