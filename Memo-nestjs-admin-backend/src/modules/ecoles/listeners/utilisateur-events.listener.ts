import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UtilisateurRef } from '../entities/utilisateur-ref.entity';

@Injectable()
export class UtilisateurEventsListener {
  private readonly logger = new Logger(UtilisateurEventsListener.name);

  constructor(
    @InjectRepository(UtilisateurRef)
    private readonly utilisateurRefRepository: Repository<UtilisateurRef>,
  ) {}

  @OnEvent('utilisateur.cree')
  @OnEvent('utilisateur.affecte')
  async handleUtilisateurCree(payload: { id: string; ecole_id: string }): Promise<void> {
    try {
      if (!payload?.id || !payload?.ecole_id) return;
      await this.utilisateurRefRepository.save({
        id: payload.id,
        ecole_id: payload.ecole_id,
      });
      this.logger.log(`Représentant local utilisateur synchronisé (id=${payload.id}, ecole_id=${payload.ecole_id})`);
    } catch (err: any) {
      this.logger.error(`Erreur synchronisation utilisateur_ref: ${err?.message}`);
    }
  }

  @OnEvent('utilisateur.supprime')
  async handleUtilisateurSupprime(payload: { id: string }): Promise<void> {
    try {
      if (!payload?.id) return;
      await this.utilisateurRefRepository.delete(payload.id);
      this.logger.log(`Représentant local utilisateur supprimé (id=${payload.id})`);
    } catch (err: any) {
      this.logger.error(`Erreur suppression utilisateur_ref: ${err?.message}`);
    }
  }
}

