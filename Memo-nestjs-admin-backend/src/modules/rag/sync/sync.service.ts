import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { AccesService } from '../../affectations';
import { FileTraitementService } from '../../documents';
import { ConversationService, MessageVue } from '../conversation/conversation.service';
import { StatutMessage } from '../conversation/entities/statut-message.enum';
import { PassageRepository } from '../indexation/passage.repository';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';

/** Une question saisie hors ligne et mise en file sur l'appareil. */
export interface QuestionEnFile {
  id_client: string;
  question: string;
  conversation_id?: string;
  pose_a?: string;
}

export type StatutTraitementFile =
  /** Traitée maintenant : réponse, « preuve insuffisante » ou refus de quota (voir `message.statut`). */
  | 'traitee'
  /** Déjà reçue lors d'un envoi précédent : le message existant est renvoyé, rien n'est recompté. */
  | 'deja_traitee'
  /** Service momentanément indisponible : garder la question en file et la renvoyer plus tard. */
  | 'a_reessayer'
  /** Impossible à traiter (conversation inconnue ou supprimée) : prévenir la personne. */
  | 'rejetee';

export interface ResultatFile {
  id_client: string;
  statut_traitement: StatutTraitementFile;
  message: MessageVue | null;
  erreur: string | null;
}

export interface PassagesHorsLigne {
  document_id: string;
  version_id: string;
  passages: { id: string; page: number | null; position: number; zone: unknown; contenu: string; langue: string | null }[];
}

/**
 * Synchronisation mobile, côté RAG (README RAG 6.6 et 7.7) :
 * - questions posées hors ligne, envoyées au retour du réseau : le quota est compté À CE MOMENT,
 *   un refus n'est jamais silencieux, un renvoi de la même file ne traite rien deux fois ;
 * - passages d'un document, pour la recherche locale de l'appareil (SQLite).
 */
@Injectable()
export class SyncService {
  private readonly logger = new Logger(SyncService.name);

  constructor(
    private readonly conversations: ConversationService,
    private readonly passages: PassageRepository,
    private readonly acces: AccesService,
    private readonly fileTraitement: FileTraitementService,
  ) {}

  /** Traite la file dans l'ordre de saisie. Ne lève pas d'erreur : chaque question a son résultat. */
  async traiterFile(perimetre: PerimetreAppelant, questions: QuestionEnFile[]): Promise<ResultatFile[]> {
    const ordre = [...questions].sort((a, b) => horodatage(a.pose_a) - horodatage(b.pose_a));
    const resultats: ResultatFile[] = [];
    let indisponible: string | null = null;

    for (const q of ordre) {
      const resultat = (statut: StatutTraitementFile, message: MessageVue | null, erreur: string | null = null) =>
        resultats.push({ id_client: q.id_client, statut_traitement: statut, message, erreur });

      // Le service vient d'échouer : inutile d'essayer les suivantes (et de consommer des appels)
      if (indisponible) {
        resultat('a_reessayer', null, indisponible);
        continue;
      }

      const deja = await this.conversations.messageParIdClient(perimetre.utilisateurId, q.id_client);
      if (deja) {
        resultat('deja_traitee', deja);
        continue;
      }

      try {
        const contexte = await this.conversations.preparerHorsLigne(
          perimetre,
          q.question,
          q.id_client,
          q.conversation_id,
          q.pose_a,
        );
        const message = await this.conversations.repondre(contexte, perimetre, q.question);
        if (message.statut === StatutMessage.ERREUR) {
          // L'échec reste visible dans l'historique ; la question pourra être renvoyée telle quelle
          await this.conversations.libererIdClient(message.id);
          indisponible = message.erreur ?? 'Service momentanément indisponible.';
          resultat('a_reessayer', null, indisponible);
          continue;
        }
        resultat('traitee', message);
      } catch (err: any) {
        if (err instanceof NotFoundException) {
          resultat('rejetee', null, 'Conversation introuvable ou supprimée.');
          continue;
        }
        // Deux envois simultanés de la même question : l'index unique a joué
        const doublon = await this.conversations.messageParIdClient(perimetre.utilisateurId, q.id_client).catch(() => null);
        if (doublon) {
          resultat('deja_traitee', doublon);
          continue;
        }
        this.logger.error(`Question hors ligne non traitée : ${err?.message ?? 'erreur inconnue'}`);
        indisponible = 'Service momentanément indisponible.';
        resultat('a_reessayer', null, indisponible);
      }
    }
    return resultats;
  }

  /**
   * Texte d'un document, découpé en passages (page, zone), pour la recherche hors ligne.
   * Droits vérifiés en direct (pas de cache) ; un document inaccessible, supprimé ou dépublié
   * répond 404, sans dire lequel des trois.
   */
  async passagesHorsLigne(utilisateurId: string, versionId: string): Promise<PassagesHorsLigne> {
    const [version, espaces] = await Promise.all([
      this.fileTraitement.trouverVersion(versionId),
      this.acces.findAccessibleEspaceIds(utilisateurId),
    ]);
    if (!version || !espaces.includes(version.espaceId) || version.supprime || !version.publie) {
      throw new NotFoundException('Document non disponible');
    }
    return {
      document_id: version.documentId,
      version_id: version.versionId,
      passages: await this.passages.passagesDeVersion(versionId),
    };
  }
}

function horodatage(date?: string): number {
  const t = date ? Date.parse(date) : Number.NaN;
  return Number.isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
}
