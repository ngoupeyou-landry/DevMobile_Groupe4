import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConversationService, PassageConserve, StatutMessage } from '../rag';
import { FileTraitementService } from '../documents';
import { ResumeUtilisateur, UtilisateursService } from '../utilisateurs';
import { SignalementRepository } from './signalement.repository';
import { Signalement, StatutSignalement } from './entities/signalement.entity';
import {
  CreerSignalementDto,
  MonSignalementDto,
  PaginatedMesSignalementsDto,
  PaginatedSignalementsDto,
  PersonneDto,
  QuerySignalementsDto,
  SignalementDetailDto,
  SignalementResumeDto,
  SourceSignalementDto,
  StatistiquesSignalementsDto,
  TraiterSignalementDto,
} from './dto/signalement.dto';
import { PerimetreAppelant, ecolesSupervisees, exigerSupervision } from '../../shared/acces/perimetre';
import { EVENEMENTS, EvenementSignalement } from '../../shared/events/noms-evenements';

const MESSAGE_INTROUVABLE = 'Signalement introuvable';

/** Réponses qui peuvent être signalées : celles qui ont réellement été données. */
const STATUTS_SIGNALABLES: StatutMessage[] = [StatutMessage.TERMINE, StatutMessage.SANS_PREUVE, StatutMessage.INTERROMPU];

/** Longueur de la question dans les listes. */
const LONGUEUR_APERCU = 200;

/**
 * Signalements de réponses (cahier EF-ET-08, supervision EF-AE-07, README RAG 7.8).
 *
 * - Toute personne peut signaler UNE fois une réponse qu'elle a reçue (application mobile).
 * - Le contexte (question, réponse, passages, versions) est demandé au RAG et COPIÉ : il reste
 *   exact même si le document est remplacé ou supprimé ensuite.
 * - Les administrateurs le traitent dans le portail : Administrateur école pour SON école,
 *   Administrateur plateforme pour toutes.
 * - Chaque création et chaque traitement est annoncé (`signalement.*`), donc tracé dans l'audit.
 */
@Injectable()
export class SignalementsService {
  constructor(
    private readonly repository: SignalementRepository,
    private readonly conversations: ConversationService,
    private readonly fileTraitement: FileTraitementService,
    private readonly utilisateurs: UtilisateursService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  // ---------------------------------------------------------------------------
  // Application mobile
  // ---------------------------------------------------------------------------

  async creer(perimetre: PerimetreAppelant, dto: CreerSignalementDto): Promise<MonSignalementDto> {
    const contexte = await this.conversations.lireMessageSignale(dto.message_id, perimetre.utilisateurId);
    if (!contexte) throw new NotFoundException('Réponse introuvable');
    if (!STATUTS_SIGNALABLES.includes(contexte.statut)) {
      throw new BadRequestException('Cette réponse ne peut pas être signalée.');
    }
    if (await this.repository.trouverParMessage(dto.message_id, perimetre.utilisateurId)) {
      throw new ConflictException('Vous avez déjà signalé cette réponse.');
    }

    let signalement: Signalement;
    try {
      signalement = await this.repository.creer({
        ecole_id: contexte.ecole_id,
        utilisateur_id: perimetre.utilisateurId,
        message_id: contexte.message_id,
        conversation_id: contexte.conversation_id,
        motif: dto.motif,
        commentaire: dto.commentaire ?? null,
        statut: StatutSignalement.NOUVEAU,
        contexte,
      });
    } catch (err: any) {
      // Deux envois simultanés : la contrainte d'unicité a joué
      if (err?.code === '23505') throw new ConflictException('Vous avez déjà signalé cette réponse.');
      throw err;
    }

    this.annoncer(EVENEMENTS.SIGNALEMENT_CREE, signalement, perimetre.utilisateurId);
    return versMonSignalement(signalement);
  }

  async mesSignalements(utilisateurId: string, page: number, limite: number): Promise<PaginatedMesSignalementsDto> {
    const [signalements, total] = await this.repository.mesSignalements(utilisateurId, page, limite);
    return {
      data: signalements.map(versMonSignalement),
      total,
      page,
      limit: limite,
      totalPages: Math.ceil(total / limite) || 1,
    };
  }

  // ---------------------------------------------------------------------------
  // Portail : supervision
  // ---------------------------------------------------------------------------

  async lister(query: QuerySignalementsDto, perimetre: PerimetreAppelant): Promise<PaginatedSignalementsDto> {
    const page = query.page || 1;
    const limite = query.limit || 20;
    const [signalements, total] = await this.repository.lister({
      ecoleIds: ecolesSupervisees(perimetre),
      ecoleId: query.ecole_id,
      statut: query.statut,
      motif: query.motif,
      recherche: query.recherche,
      page,
      limite,
    });
    const personnes = await this.utilisateurs.resumesParIds(signalements.map((s) => s.utilisateur_id));
    return {
      data: signalements.map((s) => versResume(s, personnes)),
      total,
      page,
      limit: limite,
      totalPages: Math.ceil(total / limite) || 1,
    };
  }

  async statistiques(perimetre: PerimetreAppelant): Promise<StatistiquesSignalementsDto> {
    const stats = await this.repository.statistiques(ecolesSupervisees(perimetre));
    return {
      total: stats.total ?? 0,
      nouveau: stats.nouveau ?? 0,
      en_cours: stats.en_cours ?? 0,
      traite: stats.traite ?? 0,
      rejete: stats.rejete ?? 0,
    };
  }

  /**
   * Détail : ce que l'IA a lu et répondu, et l'état ACTUEL des documents (ils ont pu être
   * remplacés, dépubliés ou supprimés depuis).
   */
  async trouver(id: string, perimetre: PerimetreAppelant): Promise<SignalementDetailDto> {
    const signalement = await this.charger(id, perimetre);
    const ctx = signalement.contexte;
    const sourcesBrutes = fusionnerSources(ctx.passages ?? [], ctx.citations ?? []);

    const [personnes, versions] = await Promise.all([
      this.utilisateurs.resumesParIds([signalement.utilisateur_id, signalement.traite_par ?? ''].filter(Boolean)),
      this.fileTraitement.resumesVersions(sourcesBrutes.map((s) => s.passage.version_id)),
    ]);

    const sources: SourceSignalementDto[] = sourcesBrutes.map(({ passage, citee }) => {
      const etat = versions.get(passage.version_id);
      return {
        numero: passage.numero,
        passage_id: passage.passage_id,
        document_id: passage.document_id,
        version_id: passage.version_id,
        titre_document: passage.titre_document,
        numero_version: passage.numero_version,
        page: passage.page,
        extrait: passage.extrait,
        citee,
        etat_actuel: !etat ? 'introuvable' : etat.supprime ? 'supprime' : !etat.publie ? 'depublie' : 'disponible',
      };
    });

    return Object.assign(versResume(signalement, personnes), {
      message_id: signalement.message_id,
      conversation_id: signalement.conversation_id,
      question_complete: ctx.question,
      question_recherche: ctx.question_recherche,
      reponse: ctx.reponse,
      statut_reponse: ctx.statut,
      modele: ctx.modele,
      repondu_a: ctx.repondu_a,
      sources,
      note_traitement: signalement.note_traitement,
      traite_par: signalement.traite_par ? personne(signalement.traite_par, personnes) : null,
    });
  }

  async traiter(id: string, dto: TraiterSignalementDto, perimetre: PerimetreAppelant): Promise<SignalementDetailDto> {
    const signalement = await this.charger(id, perimetre);
    const ancienStatut = signalement.statut;
    const clos = dto.statut === StatutSignalement.TRAITE || dto.statut === StatutSignalement.REJETE;

    await this.repository.mettreAJour(signalement.id, {
      statut: dto.statut,
      note_traitement: dto.note !== undefined ? dto.note : signalement.note_traitement,
      traite_par: clos ? perimetre.utilisateurId : null,
      traite_a: clos ? new Date() : null,
    });

    if (ancienStatut !== dto.statut) {
      this.annoncer(
        EVENEMENTS.SIGNALEMENT_TRAITE,
        Object.assign(new Signalement(), signalement, { statut: dto.statut }),
        perimetre.utilisateurId,
        ancienStatut,
      );
    }
    return this.trouver(signalement.id, perimetre);
  }

  // ---------------------------------------------------------------------------
  // Outils
  // ---------------------------------------------------------------------------

  /** Signalement d'une école supervisée par l'appelant ; sinon 404 (403 s'il n'est pas administrateur). */
  private async charger(id: string, perimetre: PerimetreAppelant): Promise<Signalement> {
    ecolesSupervisees(perimetre);
    const signalement = await this.repository.trouver(id);
    if (!signalement) throw new NotFoundException(MESSAGE_INTROUVABLE);
    exigerSupervision(perimetre, signalement.ecole_id, MESSAGE_INTROUVABLE);
    return signalement;
  }

  private annoncer(nom: string, s: Signalement, auteurId: string, ancienStatut?: string): void {
    const evenement: EvenementSignalement = {
      signalementId: s.id,
      ecoleId: s.ecole_id,
      messageId: s.message_id,
      motif: s.motif,
      auteurId,
      statut: s.statut,
      ancienStatut,
    };
    this.eventEmitter.emit(nom, evenement);
  }
}

function versMonSignalement(s: Signalement): MonSignalementDto {
  return {
    id: s.id,
    message_id: s.message_id,
    conversation_id: s.conversation_id,
    motif: s.motif,
    commentaire: s.commentaire,
    statut: s.statut,
    cree_a: s.cree_a,
    traite_a: s.traite_a,
  };
}

function versResume(s: Signalement, personnes: Map<string, ResumeUtilisateur>): SignalementResumeDto {
  const question = s.contexte?.question ?? '';
  return {
    id: s.id,
    ecole_id: s.ecole_id,
    motif: s.motif,
    statut: s.statut,
    question: question.length > LONGUEUR_APERCU ? `${question.slice(0, LONGUEUR_APERCU - 1)}…` : question,
    commentaire: s.commentaire,
    auteur: personne(s.utilisateur_id, personnes),
    nb_sources: s.contexte?.citations?.length ?? 0,
    cree_a: s.cree_a,
    traite_a: s.traite_a,
  };
}

function personne(id: string, personnes: Map<string, ResumeUtilisateur>): PersonneDto {
  const p = personnes.get(id);
  return { id, nom_complet: p?.nom_complet ?? null, email: p?.email ?? null };
}

/**
 * Passages transmis au modèle, chacun marqué « cité » s'il apparaît dans la réponse validée.
 * Les citations sont en tête, dans l'ordre de leur numéro.
 */
export function fusionnerSources(
  passages: PassageConserve[],
  citations: PassageConserve[],
): { passage: PassageConserve; citee: boolean }[] {
  const cites = new Set(citations.map((c) => c.passage_id));
  const tous = passages.length > 0 ? passages : citations;
  return [...tous]
    .map((passage) => ({ passage, citee: cites.has(passage.passage_id) }))
    .sort((a, b) => Number(b.citee) - Number(a.citee) || a.passage.numero - b.passage.numero);
}
