import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { FileTraitementService } from '../services/file-traitement.service';

/** Toutes les 5 minutes : remise en file des versions bloquées « en cours ». */
@Injectable()
export class VersionsBloqueesTask {
  private readonly logger = new Logger(VersionsBloqueesTask.name);

  constructor(private readonly fileTraitement: FileTraitementService) {}

  @Interval(5 * 60_000)
  async executer(): Promise<void> {
    try {
      await this.fileTraitement.remettreEnFileVersionsBloquees();
    } catch (err: any) {
      this.logger.error(`Surveillance des versions bloquées impossible : ${err?.message}`);
    }
  }
}
