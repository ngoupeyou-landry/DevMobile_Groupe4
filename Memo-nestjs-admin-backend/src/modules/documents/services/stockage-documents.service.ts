import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { SupabaseService } from '../../../shared/supabase';

/**
 * Accès aux fichiers originaux dans le bucket privé de Supabase Storage (README RAG, 5.6).
 * Le reste du module ne connaît que cette classe : changer de stockage ne toucherait qu'ici.
 */
@Injectable()
export class StockageDocumentsService {
  private readonly logger = new Logger(StockageDocumentsService.name);

  constructor(private readonly supabase: SupabaseService) {}

  /**
   * Chemin d'un fichier : l'école en tête facilite l'isolation et les purges.
   * `{ecole}/{espace d'origine}/{document}/{version}/{empreinte}.{extension}`
   * (un document déplacé garde son chemin : seul le champ `espace_id` change).
   */
  chemin(ecoleId: string, espaceId: string, documentId: string, versionId: string, empreinte: string, extension: string): string {
    return `${ecoleId}/${espaceId}/${documentId}/${versionId}/${empreinte}.${extension}`;
  }

  async deposer(chemin: string, contenu: Buffer, typeMime: string): Promise<void> {
    await this.executer('dépôt', () =>
      this.supabase.uploadFile(chemin, contenu, { contentType: typeMime, upsert: false }),
    );
  }

  async lire(chemin: string): Promise<Buffer> {
    const blob = await this.executer('lecture', () => this.supabase.downloadFile(chemin));
    return Buffer.from(await blob.arrayBuffer());
  }

  /** URL de courte durée. À n'appeler qu'APRÈS avoir vérifié les droits sur l'espace. */
  async urlSignee(chemin: string, dureeSecondes: number): Promise<string> {
    return this.executer('signature d’URL', () => this.supabase.createSignedUrl(chemin, dureeSecondes));
  }

  /** Suppression sans échec bloquant (nettoyage après une erreur). */
  async supprimerSansErreur(chemins: string[]): Promise<void> {
    try {
      await this.supabase.deleteFiles(chemins);
    } catch (err: any) {
      this.logger.error(`Nettoyage du stockage impossible : ${err?.message}`);
    }
  }

  private async executer<T>(operation: string, travail: () => Promise<T>): Promise<T> {
    try {
      return await travail();
    } catch (err: any) {
      // Le détail technique reste dans les journaux, pas dans la réponse
      this.logger.error(`Échec Supabase Storage (${operation}) : ${err?.message}`);
      throw new ServiceUnavailableException(
        'Le stockage des documents est momentanément indisponible. Réessayez dans quelques instants.',
      );
    }
  }
}
