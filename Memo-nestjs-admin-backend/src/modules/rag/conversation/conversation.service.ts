import {
  HttpException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { FileTraitementService } from '../../documents';
import { RechercheService, ResultatRecherche } from '../retrieval/recherche.service';
import { ErreurLlm, LLM_CLIENT, LlmClient } from '../generation/llm.client';
import {
  PassagePrompt,
  REPONSE_AUCUN_ESPACE,
  REPONSE_PREUVE_INSUFFISANTE,
  TourPrecedent,
  dependDuContexte,
  promptReformulation,
  promptReponse,
} from '../generation/prompt';
import { validerCitations } from '../generation/citations';
import { ConversationRepository } from './conversation.repository';
import { ConversationEntity } from './entities/conversation.entity';
import { MessageEntity } from './entities/message.entity';
import { PassageConserve, StatutMessage } from './entities/statut-message.enum';
import { PerimetreAppelant } from '../../../shared/acces/perimetre';
import { AccesCacheService } from '../cache/acces-cache.service';
import { QuotaService, Reservation } from '../quota/quota.service';

/** Événements envoyés au client pendant une réponse en flux (contrat pour l'équipe mobile). */
export type EvenementFlux =
  | { type: 'debut'; donnees: { conversation_id: string; message_id: string } }
  | { type: 'etape'; donnees: { etape: 'recherche' | 'redaction' } }
  | { type: 'jeton'; donnees: { texte: string } }
  | { type: 'fin'; donnees: MessageVue }
  | { type: 'erreur'; donnees: { message: string; message_id: string | null } };

export type Emetteur = (evenement: EvenementFlux) => void;

/** Citation telle qu'affichée, avec sa disponibilité ACTUELLE pour la personne. */
export interface CitationVue extends Omit<PassageConserve, 'extrait'> {
  /** Extrait du passage ; null si la source n'est plus disponible. */
  extrait: string | null;
  /**
   * Faux si la personne n'a plus accès à l'espace de la source, ou si le document a été
   * supprimé ou dépublié depuis (« source non disponible »).
   */
  disponible: boolean;
}

export interface MessageVue {
  id: string;
  conversation_id: string;
  question: string;
  reponse: string | null;
  statut: StatutMessage;
  /** Vrai si la réponse a été coupée en route : le texte reçu est conservé mais incomplet. */
  incomplet: boolean;
  modele: string | null;
  citations: CitationVue[];
  erreur: string | null;
  /** Message lié au quota (seuil approché, quota dépassé en mode « alerte »). */
  avertissement: string | null;
  /**
   * Documents (et versions) dont dépendent les références de la réponse : hors ligne, la
   * réponse n'est présentée « disponible » que si TOUS sont sur l'appareil (EF-TT-03).
   */
  documents_requis: { document_id: string; version_id: string }[];
  /** Identifiant donné par l'application (question posée hors ligne), sinon null. */
  id_client: string | null;
  duree_ms: number | null;
  cree_a: Date;
  termine_a: Date | null;
}

interface Contexte {
  conversation: ConversationEntity;
  historique: TourPrecedent[];
  nouvelle: boolean;
  /** Question venue de la file hors ligne : identifiant de l'appareil et date de saisie. */
  idClient?: string;
  poseHorsLigneA?: string;
}

/** Ce que le RAG fournit au module Signalements (copie figée au moment du signalement). */
export interface ContexteMessageSignale {
  message_id: string;
  conversation_id: string;
  ecole_id: string;
  question: string;
  question_recherche: string | null;
  reponse: string | null;
  statut: StatutMessage;
  modele: string | null;
  reranker: string | null;
  /** Passages transmis au modèle, avec document, version, page et extrait. */
  passages: PassageConserve[];
  /** Passages réellement cités dans la réponse. */
  citations: PassageConserve[];
  repondu_a: Date;
}

/** Conversation telle que synchronisée vers l'appareil. */
export interface ConversationSync {
  id: string;
  titre: string;
  cree_a: Date;
  mis_a_jour_a: Date;
  /** Vrai : l'appareil doit effacer cette conversation. */
  supprimee: boolean;
}

export interface SynchronisationConversations {
  /** À renvoyer à la prochaine synchronisation. */
  curseur: string;
  /** Vrai : il reste des changements, rappeler tout de suite avec le nouveau curseur. */
  encore: boolean;
  conversations: ConversationSync[];
  messages: MessageVue[];
}

/** Nombre maximal de conversations renvoyées par synchronisation. */
const CONVERSATIONS_PAR_SYNC = 100;

/** Nombre d'échanges précédents gardés comme contexte (« dans les limites configurées », cahier 4.2). */
const TOURS_HISTORIQUE = 3;

/**
 * Poser une question et obtenir une réponse citée (README RAG, 6.2), puis la garder dans
 * l'historique (cahier 4.3).
 *
 * Étapes : conversation → message « en cours » → reformulation si la question dépend des échanges
 * précédents → recherche filtrée par les droits → rédaction en flux → validation des citations →
 * enregistrement avec le contexte d'autorisation → annonce `message.genere`.
 */
@Injectable()
export class ConversationService {
  private readonly logger = new Logger(ConversationService.name);
  private readonly maxJetons: number;

  constructor(
    private readonly repository: ConversationRepository,
    private readonly recherche: RechercheService,
    private readonly acces: AccesCacheService,
    private readonly fileTraitement: FileTraitementService,
    @Inject(LLM_CLIENT) private readonly llm: LlmClient,
    private readonly eventEmitter: EventEmitter2,
    config: ConfigService,
    private readonly quota: QuotaService,
  ) {
    this.maxJetons = Number(config.get('LLM_MAX_JETONS')) || 800;
  }

  // ---------------------------------------------------------------------------
  // Poser une question
  // ---------------------------------------------------------------------------

  /**
   * Vérifications faites AVANT d'ouvrir un flux (conversation existante et à soi) : leurs erreurs
   * sont donc renvoyées normalement (404), et non au milieu d'un flux déjà commencé.
   */
  async preparer(perimetre: PerimetreAppelant, question: string, conversationId?: string): Promise<Contexte> {
    if (conversationId) {
      const conversation = await this.repository.trouverConversation(conversationId, perimetre.utilisateurId);
      if (!conversation) throw new NotFoundException('Conversation introuvable');
      const echanges = await this.repository.derniersEchanges(conversation.id, TOURS_HISTORIQUE);
      return {
        conversation,
        historique: echanges.map((m) => ({ question: m.question, reponse: m.reponse ?? '' })),
        nouvelle: false,
      };
    }
    const conversation = await this.repository.creerConversation({
      utilisateur_id: perimetre.utilisateurId,
      ecole_id: perimetre.ecoleRattachementId,
      titre: titreDepuisQuestion(question),
    });
    return { conversation, historique: [], nouvelle: true };
  }

  /** Répond à la question. Ne lève pas d'erreur : un échec est enregistré et annoncé. */
  async repondre(
    contexte: Contexte,
    perimetre: PerimetreAppelant,
    question: string,
    emettre: Emetteur = () => undefined,
    signal?: AbortSignal,
  ): Promise<MessageVue> {
    const debut = Date.now();
    const message = await this.repository.creerMessage({
      conversation_id: contexte.conversation.id,
      utilisateur_id: perimetre.utilisateurId,
      ecole_id: contexte.conversation.ecole_id,
      question,
      statut: StatutMessage.EN_COURS,
      modele: this.llm.modele,
      id_client: contexte.idClient ?? null,
    });
    emettre({ type: 'debut', donnees: { conversation_id: contexte.conversation.id, message_id: message.id } });

    let texteRecu = '';
    let reservation: Reservation | null = null;
    const parametres: Record<string, unknown> = { modele_reponse: this.llm.modele };
    if (contexte.poseHorsLigneA) parametres.pose_hors_ligne_a = contexte.poseHorsLigneA;
    try {
      // 6. Reformulation, seulement si la question dépend des échanges précédents
      emettre({ type: 'etape', donnees: { etape: 'recherche' } });
      const questionRecherche = await this.reformuler(question, contexte.historique, signal);
      parametres.reformulee = questionRecherche !== question;

      // 2 à 9. Recherche filtrée par les droits (court-circuit si aucun espace, seuil de pertinence)
      const resultat = await this.recherche.rechercher(perimetre.utilisateurId, questionRecherche);
      Object.assign(parametres, {
        reranker: resultat.reranker,
        nb_candidats: resultat.nbCandidats,
        recherche_ms: resultat.dureeMs,
      });
      const passages = this.versPassagesConserves(resultat);
      const espaces = resultat.espacesAccessibles;

      if (resultat.statut !== 'ok') {
        // Pas de source : la réponse vient du serveur, sans appeler le modèle
        const texte = resultat.statut === 'aucun_espace' ? REPONSE_AUCUN_ESPACE : REPONSE_PREUVE_INSUFFISANTE;
        emettre({ type: 'jeton', donnees: { texte } });
        return this.terminer(message, emettre, debut, {
          question_recherche: parametres.reformulee ? questionRecherche : null,
          reponse: texte,
          statut: StatutMessage.SANS_PREUVE,
          modele: null,
          passages: [],
          citations: [],
          espaces_accessibles: espaces,
          parametres,
        });
      }

      // 5. Quota : réservé juste avant le modèle (une question sans source ne compte pas)
      reservation = await this.quota.reserver(perimetre);
      parametres.quota_compte = reservation.comptee;
      if (reservation.avertissement) parametres.avertissement_quota = reservation.avertissement;
      if (!reservation.autorisee) {
        this.quota.signalerRefus(reservation, message.id);
        return this.terminer(message, emettre, debut, {
          question_recherche: parametres.reformulee ? questionRecherche : null,
          reponse: reservation.motifRefus,
          statut: StatutMessage.REFUSE_QUOTA,
          modele: null,
          passages: [],
          citations: [],
          espaces_accessibles: espaces,
          parametres,
        });
      }

      // 10. Rédaction en flux
      emettre({ type: 'etape', donnees: { etape: 'redaction' } });
      const debutRedaction = Date.now();
      const requete = promptReponse(
        question,
        passages.map<PassagePrompt>((p) => ({
          numero: p.numero,
          titreDocument: p.titre_document,
          page: p.page,
          contenu: p.extrait,
        })),
        contexte.historique,
        this.maxJetons,
      );
      const genere = await this.llm.genererFlux(
        requete,
        (morceau) => {
          texteRecu += morceau;
          emettre({ type: 'jeton', donnees: { texte: morceau } });
        },
        signal,
      );
      parametres.redaction_ms = Date.now() - debutRedaction;
      parametres.raison_fin = genere.raisonFin;
      parametres.temperature = requete.temperature;

      // 11. On ne croit pas le modèle sur parole : citations vérifiées
      const validation = validerCitations(genere.texte, passages.length);
      parametres.marqueurs_retires = validation.marqueursRetires;
      const citations = validation.numerosCites.map((n) => passages[n - 1]);

      // 12. Enregistrement complet, avec le contexte d'autorisation
      return this.terminer(message, emettre, debut, {
        question_recherche: parametres.reformulee ? questionRecherche : null,
        reponse: validation.texte,
        statut: validation.sansPreuve ? StatutMessage.SANS_PREUVE : StatutMessage.TERMINE,
        passages,
        citations,
        espaces_accessibles: espaces,
        jetons_entree: genere.jetonsEntree,
        jetons_sortie: genere.jetonsSortie,
        parametres,
      });
    } catch (err: any) {
      // Quota annulé si la génération a échoué, ou si la personne est partie avant le premier mot
      if (reservation?.comptee && (!signal?.aborted || texteRecu === '')) {
        await this.quota.annuler(reservation);
        parametres.quota_compte = false;
      }
      return this.echouer(message, emettre, debut, err, texteRecu, parametres, signal);
    }
  }

  // ---------------------------------------------------------------------------
  // Historique (consulter_historique)
  // ---------------------------------------------------------------------------

  async listerConversations(utilisateurId: string, page: number, limite: number) {
    const [resumes, total] = await this.repository.listerConversations(utilisateurId, page, limite);
    return {
      data: resumes.map((r) => ({
        id: r.conversation.id,
        titre: r.conversation.titre,
        nb_messages: r.nbMessages,
        derniere_question: r.derniereQuestion,
        cree_a: r.conversation.cree_a,
        mis_a_jour_a: r.conversation.mis_a_jour_a,
      })),
      total,
      page,
      limit: limite,
      totalPages: Math.ceil(total / limite) || 1,
    };
  }

  /**
   * Une conversation et ses messages. Chaque citation indique si sa source est ENCORE accessible :
   * si le droit a été retiré, la réponse reste dans l'historique mais la source est « non
   * disponible » (cahier 4.7, EF-AE-06).
   */
  async trouverConversation(id: string, utilisateurId: string) {
    const conversation = await this.repository.trouverConversation(id, utilisateurId);
    if (!conversation) throw new NotFoundException('Conversation introuvable');
    const messages = await this.repository.messagesDe(conversation.id);
    const estDisponible = await this.disponibilites(messages, utilisateurId);
    return {
      id: conversation.id,
      titre: conversation.titre,
      cree_a: conversation.cree_a,
      mis_a_jour_a: conversation.mis_a_jour_a,
      messages: messages.map((m) => this.versVue(m, estDisponible)),
    };
  }

  async renommer(id: string, utilisateurId: string, titre: string): Promise<void> {
    const conversation = await this.repository.trouverConversation(id, utilisateurId);
    if (!conversation) throw new NotFoundException('Conversation introuvable');
    await this.repository.renommerConversation(conversation.id, titre.trim().slice(0, 200));
  }

  /** Suppression logique : la conversation disparaît de l'historique de la personne. */
  async supprimer(id: string, utilisateurId: string): Promise<void> {
    const conversation = await this.repository.trouverConversation(id, utilisateurId);
    if (!conversation) throw new NotFoundException('Conversation introuvable');
    await this.repository.supprimerConversation(conversation.id);
  }

  // ---------------------------------------------------------------------------
  // Signalements (README RAG 7.8)
  // ---------------------------------------------------------------------------

  /**
   * Contexte complet d'un message, pour le module Signalements : question, réponse, passages
   * transmis au modèle, citations et VERSION des documents. Null si le message n'appartient pas
   * à cette personne. Le RAG n'appelle jamais Signalements : il répond quand on le lui demande.
   */
  async lireMessageSignale(messageId: string, utilisateurId: string): Promise<ContexteMessageSignale | null> {
    const message = await this.repository.trouverMessage(messageId);
    if (!message || message.utilisateur_id !== utilisateurId) return null;
    return {
      message_id: message.id,
      conversation_id: message.conversation_id,
      ecole_id: message.ecole_id,
      question: message.question,
      question_recherche: message.question_recherche ?? null,
      reponse: message.reponse ?? null,
      statut: message.statut,
      modele: message.modele ?? null,
      reranker: typeof message.parametres?.reranker === 'string' ? message.parametres.reranker : null,
      passages: message.passages ?? [],
      citations: message.citations ?? [],
      repondu_a: message.termine_a ?? message.cree_a,
    };
  }

  // ---------------------------------------------------------------------------
  // Synchronisation mobile (README RAG 6.6)
  // ---------------------------------------------------------------------------

  /**
   * Prépare une question venue de la file hors ligne. L'appareil peut avoir commencé la
   * conversation hors ligne : il en a choisi l'identifiant, et elle est créée à la première
   * question reçue. Une conversation d'une autre personne, ou supprimée, est refusée (404).
   */
  async preparerHorsLigne(
    perimetre: PerimetreAppelant,
    question: string,
    idClient: string,
    conversationId?: string,
    poseHorsLigneA?: string,
  ): Promise<Contexte> {
    let contexte: Contexte;
    const existante = conversationId ? await this.repository.trouverConversationBrute(conversationId) : null;
    if (conversationId && !existante) {
      const conversation = await this.repository.creerConversationAvecId({
        id: conversationId,
        utilisateur_id: perimetre.utilisateurId,
        ecole_id: perimetre.ecoleRattachementId,
        titre: titreDepuisQuestion(question),
      });
      contexte = { conversation, historique: [], nouvelle: true };
    } else {
      contexte = await this.preparer(perimetre, question, conversationId);
    }
    return { ...contexte, idClient, poseHorsLigneA };
  }

  /** Message déjà reçu avec cet identifiant client (envoi répété de la file). */
  async messageParIdClient(utilisateurId: string, idClient: string): Promise<MessageVue | null> {
    const message = await this.repository.messageParIdClient(utilisateurId, idClient);
    if (!message) return null;
    const estDisponible = await this.disponibilites([message], utilisateurId);
    return this.versVue(message, estDisponible);
  }

  /** Après un échec du modèle, la question pourra être renvoyée avec le même identifiant. */
  async libererIdClient(messageId: string): Promise<void> {
    await this.repository.libererIdClient(messageId);
  }

  /**
   * Historique modifié depuis le curseur : conversations (supprimées comprises) et messages,
   * avec l'état ACTUEL des sources citées et les documents requis pour le hors ligne.
   */
  async synchroniser(utilisateurId: string, curseur?: string): Promise<SynchronisationConversations> {
    const debut = new Date();
    const depuis = curseur ? new Date(curseur) : null;
    const conversations = await this.repository.conversationsModifiees(utilisateurId, depuis, CONVERSATIONS_PAR_SYNC);
    const encore = conversations.length === CONVERSATIONS_PAR_SYNC;

    const actives = conversations.filter((c) => !c.supprime_a);
    const messages = await this.repository.messagesModifies(
      actives.map((c) => c.id),
      depuis,
    );
    const estDisponible = await this.disponibilites(messages, utilisateurId);

    return {
      // Lot incomplet : on reprend à la dernière conversation vue (les doublons sont sans effet)
      curseur: encore ? conversations[conversations.length - 1].mis_a_jour_a.toISOString() : debut.toISOString(),
      encore,
      conversations: conversations.map((c) => ({
        id: c.id,
        titre: c.titre,
        cree_a: c.cree_a,
        mis_a_jour_a: c.mis_a_jour_a,
        supprimee: !!c.supprime_a,
      })),
      messages: messages.map((m) => this.versVue(m, estDisponible)),
    };
  }

  // ---------------------------------------------------------------------------
  // Outils internes
  // ---------------------------------------------------------------------------

  /**
   * Disponibilité ACTUELLE des sources citées : espace encore accessible, document ni supprimé,
   * ni dépublié depuis (cahier 4.7, EF-AE-06).
   */
  private async disponibilites(
    messages: MessageEntity[],
    utilisateurId: string,
  ): Promise<(c: PassageConserve) => boolean> {
    const versionIds = messages.flatMap((m) => (m.citations ?? []).map((c) => c.version_id));
    if (versionIds.length === 0) return () => false;
    const [espaces, versions] = await Promise.all([
      this.acces.findAccessibleEspaceIds(utilisateurId),
      this.fileTraitement.resumesVersions(versionIds),
    ]);
    const accessibles = new Set(espaces);
    return (c: PassageConserve) => {
      const etat = versions.get(c.version_id);
      return accessibles.has(c.espace_id) && !!etat && !etat.supprime && etat.publie;
    };
  }

  /** Question autonome pour la recherche ; en cas d'échec, la question telle quelle. */
  private async reformuler(question: string, historique: TourPrecedent[], signal?: AbortSignal): Promise<string> {
    if (historique.length === 0 || !dependDuContexte(question)) return question;
    try {
      const resultat = await this.llm.generer(promptReformulation(question, historique), signal);
      const reformulee = resultat.texte.trim().replace(/^["«\s]+|["»\s]+$/g, '');
      return reformulee.length >= 3 && reformulee.length <= 1000 ? reformulee : question;
    } catch (err: any) {
      if (signal?.aborted) throw err;
      this.logger.warn(`Reformulation impossible, question d’origine utilisée : ${err?.message}`);
      return question;
    }
  }

  private versPassagesConserves(resultat: ResultatRecherche): PassageConserve[] {
    return resultat.passages.map((p, i) => ({
      numero: i + 1,
      passage_id: p.id,
      document_id: p.documentId,
      version_id: p.versionId,
      espace_id: p.espaceId,
      titre_document: p.titreDocument,
      numero_version: p.numeroVersion,
      page: p.page,
      zone: p.zone,
      extrait: p.contenu,
      trouve_par: p.trouvePar,
    }));
  }

  private async terminer(
    message: MessageEntity,
    emettre: Emetteur,
    debut: number,
    changements: Partial<MessageEntity>,
  ): Promise<MessageVue> {
    const complet: Partial<MessageEntity> = { ...changements, duree_ms: Date.now() - debut, termine_a: new Date() };
    await this.repository.mettreAJourMessage(message.id, complet);
    await this.repository.toucherConversation(message.conversation_id);
    const enregistre = Object.assign(new MessageEntity(), message, complet);

    // 13. Annonce, pour les métriques (jamais le texte de la question)
    this.eventEmitter.emit('message.genere', {
      messageId: message.id,
      utilisateurId: message.utilisateur_id,
      ecoleId: message.ecole_id,
      statut: enregistre.statut,
      modele: enregistre.modele,
      dureeMs: enregistre.duree_ms,
      jetonsEntree: enregistre.jetons_entree ?? null,
      jetonsSortie: enregistre.jetons_sortie ?? null,
      nbCitations: enregistre.citations?.length ?? 0,
    });

    // Juste après la réponse, les sources citées viennent d'être retrouvées : elles sont disponibles
    const vue = this.versVue(enregistre, () => true);
    emettre({ type: 'fin', donnees: vue });
    return vue;
  }

  /**
   * Échec du modèle, de la recherche ou du serveur : message clair, PAS de repli silencieux
   * (README RAG, 11). Si la personne est partie en route, le texte reçu est gardé (« interrompu »).
   */
  private async echouer(
    message: MessageEntity,
    emettre: Emetteur,
    debut: number,
    err: any,
    texteRecu: string,
    parametres: Record<string, unknown>,
    signal?: AbortSignal,
  ): Promise<MessageVue> {
    const interrompu = !!signal?.aborted;
    const texteErreur = interrompu
      ? 'Réponse interrompue.'
      : err instanceof ErreurLlm
        ? 'Le modèle de langage est momentanément indisponible. Réessayez dans quelques instants.'
        : err instanceof HttpException
          ? String((err.getResponse() as { message?: string })?.message ?? err.message)
          : 'Une erreur est survenue pendant la préparation de la réponse.';
    this.logger.warn(`Message ${message.id} en échec : ${err?.message ?? 'erreur inconnue'}`);

    const vue = await this.terminer(message, () => undefined, debut, {
      reponse: interrompu && texteRecu ? texteRecu : null,
      statut: interrompu ? StatutMessage.INTERROMPU : StatutMessage.ERREUR,
      erreur: texteErreur,
      parametres,
    }).catch(() => null);
    emettre({ type: 'erreur', donnees: { message: texteErreur, message_id: message.id } });
    return (
      vue ?? {
        id: message.id,
        conversation_id: message.conversation_id,
        question: message.question,
        reponse: null,
        statut: StatutMessage.ERREUR,
        incomplet: false,
        modele: message.modele,
        citations: [],
        erreur: texteErreur,
        avertissement: null,
        documents_requis: [],
        id_client: message.id_client ?? null,
        duree_ms: Date.now() - debut,
        cree_a: message.cree_a,
        termine_a: new Date(),
      }
    );
  }

  /**
   * Vue d'un message. Une citation dont la source n'est plus consultable garde sa référence
   * (document, version, page) mais perd son extrait : la personne n'a plus le droit de le lire.
   */
  private versVue(m: MessageEntity, estDisponible: (c: PassageConserve) => boolean): MessageVue {
    return {
      id: m.id,
      conversation_id: m.conversation_id,
      question: m.question,
      reponse: m.reponse ?? null,
      statut: m.statut,
      incomplet: m.statut === StatutMessage.INTERROMPU,
      modele: m.modele ?? null,
      citations: (m.citations ?? []).map((c) => {
        const disponible = estDisponible(c);
        return { ...c, extrait: disponible ? c.extrait : null, disponible };
      }),
      erreur: m.erreur ?? null,
      avertissement: typeof m.parametres?.avertissement_quota === 'string' ? m.parametres.avertissement_quota : null,
      documents_requis: documentsRequis(m.citations ?? []),
      id_client: m.id_client ?? null,
      duree_ms: m.duree_ms ?? null,
      cree_a: m.cree_a,
      termine_a: m.termine_a ?? null,
    };
  }
}

/** Titre d'une nouvelle conversation : le début de sa première question. */
export function titreDepuisQuestion(question: string): string {
  const propre = question.replace(/\s+/g, ' ').trim();
  return propre.length <= 80 ? propre : `${propre.slice(0, 77).trimEnd()}…`;
}

/** Documents distincts cités par une réponse, avec la version utilisée. */
export function documentsRequis(citations: PassageConserve[]): { document_id: string; version_id: string }[] {
  const vus = new Map<string, { document_id: string; version_id: string }>();
  for (const c of citations) vus.set(`${c.document_id}|${c.version_id}`, { document_id: c.document_id, version_id: c.version_id });
  return [...vus.values()];
}
