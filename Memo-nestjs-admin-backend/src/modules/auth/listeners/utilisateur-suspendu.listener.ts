import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { TokenService } from '../token.service';

export interface UtilisateurSuspenduEvent {
  utilisateurId: string;
}

@Injectable()
export class UtilisateurSuspenduListener {
  private readonly logger = new Logger(UtilisateurSuspenduListener.name);

  constructor(private readonly tokenService: TokenService) {}

  /** Un compte suspendu ou supprimé perd toutes ses sessions. */
  @OnEvent('utilisateur.suspendu', { async: true })
  @OnEvent('utilisateur.supprime', { async: true })
  async handleUtilisateurSuspendu(event: UtilisateurSuspenduEvent): Promise<void> {
    try {
      if (!event?.utilisateurId) {
        return;
      }
      this.logger.log(
        `Révocation de tous les refresh tokens suite à la suspension de l'utilisateur ${event.utilisateurId}`,
      );
      await this.tokenService.revoquerTous(event.utilisateurId);
    } catch (err: any) {
      this.logger.error(
        `Erreur lors de la révocation des jetons pour l'utilisateur suspendu ${event?.utilisateurId}: ${err?.message}`,
        err?.stack,
      );
    }
  }
}
