import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { RefreshTokenRepository } from '../refresh-token.repository';

@Injectable()
export class PurgeRefreshTokensTask {
  private readonly logger = new Logger(PurgeRefreshTokensTask.name);

  constructor(private readonly refreshTokenRepository: RefreshTokenRepository) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async handlePurge(): Promise<void> {
    this.logger.log('Démarrage de la purge des refresh tokens expirés depuis plus de 7 jours');
    const dateLimite = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    try {
      const supprimes = await this.refreshTokenRepository.supprimerExpiresAvant(dateLimite);
      this.logger.log(`Purge terminée : ${supprimes} refresh tokens supprimés.`);
    } catch (err: any) {
      this.logger.error(
        `Erreur lors de la purge des refresh tokens : ${err?.message}`,
        err?.stack,
      );
    }
  }
}
