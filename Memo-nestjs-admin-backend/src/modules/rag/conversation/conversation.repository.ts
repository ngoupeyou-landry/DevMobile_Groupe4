import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, In, IsNull, Repository } from 'typeorm';
import { ConversationEntity } from './entities/conversation.entity';
import { MessageEntity } from './entities/message.entity';
import { StatutMessage } from './entities/statut-message.enum';

export interface ResumeConversation {
  conversation: ConversationEntity;
  nbMessages: number;
  derniereQuestion: string | null;
}

@Injectable()
export class ConversationRepository {
  constructor(
    @InjectRepository(ConversationEntity) private readonly conversations: Repository<ConversationEntity>,
    @InjectRepository(MessageEntity) private readonly messages: Repository<MessageEntity>,
  ) {}

  async creerConversation(donnees: Partial<ConversationEntity>): Promise<ConversationEntity> {
    return this.conversations.save(this.conversations.create(donnees));
  }

  /** Conversation non supprimée qui appartient à cette personne, sinon null. */
  async trouverConversation(id: string, utilisateurId: string): Promise<ConversationEntity | null> {
    return this.conversations.findOne({ where: { id, utilisateur_id: utilisateurId, supprime_a: IsNull() } });
  }

  async listerConversations(utilisateurId: string, page: number, limite: number): Promise<[ResumeConversation[], number]> {
    const [conversations, total] = await this.conversations.findAndCount({
      where: { utilisateur_id: utilisateurId, supprime_a: IsNull() },
      order: { mis_a_jour_a: 'DESC' },
      skip: (page - 1) * limite,
      take: limite,
    });
    if (conversations.length === 0) return [[], total];

    const statistiques: { conversation_id: string; nb: string; derniere: string | null }[] = await this.messages
      .createQueryBuilder('m')
      .select('m.conversation_id', 'conversation_id')
      .addSelect('COUNT(*)', 'nb')
      .addSelect('(ARRAY_AGG(m.question ORDER BY m.cree_a DESC))[1]', 'derniere')
      .where('m.conversation_id IN (:...ids)', { ids: conversations.map((c) => c.id) })
      .groupBy('m.conversation_id')
      .getRawMany();
    const parId = new Map(statistiques.map((s) => [s.conversation_id, s]));

    return [
      conversations.map((c) => ({
        conversation: c,
        nbMessages: Number(parId.get(c.id)?.nb ?? 0),
        derniereQuestion: parId.get(c.id)?.derniere ?? null,
      })),
      total,
    ];
  }

  async messagesDe(conversationId: string): Promise<MessageEntity[]> {
    return this.messages.find({ where: { conversation_id: conversationId }, order: { cree_a: 'ASC' } });
  }

  /** Derniers échanges réussis, du plus ancien au plus récent (contexte d'une question de suite). */
  async derniersEchanges(conversationId: string, nombre: number): Promise<MessageEntity[]> {
    const derniers = await this.messages.find({
      where: { conversation_id: conversationId, statut: In([StatutMessage.TERMINE, StatutMessage.SANS_PREUVE]) },
      order: { cree_a: 'DESC' },
      take: nombre,
    });
    return derniers.reverse();
  }

  async creerMessage(donnees: Partial<MessageEntity>): Promise<MessageEntity> {
    return this.messages.save(this.messages.create(donnees));
  }

  async mettreAJourMessage(id: string, changements: Partial<MessageEntity>): Promise<void> {
    await this.messages.update({ id }, changements as never);
  }

  async trouverMessage(id: string): Promise<MessageEntity | null> {
    return this.messages.findOne({ where: { id } });
  }

  async toucherConversation(id: string): Promise<void> {
    await this.conversations.update({ id }, { mis_a_jour_a: new Date() });
  }

  // mis_a_jour_a est posé explicitement : la synchronisation mobile s'en sert comme curseur
  async renommerConversation(id: string, titre: string): Promise<void> {
    await this.conversations.update({ id }, { titre, mis_a_jour_a: new Date() });
  }

  async supprimerConversation(id: string): Promise<void> {
    const maintenant = new Date();
    await this.conversations.update({ id }, { supprime_a: maintenant, mis_a_jour_a: maintenant });
  }

  // ---------------------------------------------------------------------------
  // Synchronisation mobile
  // ---------------------------------------------------------------------------

  /** Conversation quel que soit son propriétaire ou son état (questions envoyées hors ligne). */
  async trouverConversationBrute(id: string): Promise<ConversationEntity | null> {
    return this.conversations.findOne({ where: { id } });
  }

  /** Création avec l'identifiant choisi par l'appareil (conversation commencée hors ligne). */
  async creerConversationAvecId(donnees: Partial<ConversationEntity> & { id: string }): Promise<ConversationEntity> {
    await this.conversations.insert(this.conversations.create(donnees));
    return (await this.conversations.findOne({ where: { id: donnees.id } }))!;
  }

  async messageParIdClient(utilisateurId: string, idClient: string): Promise<MessageEntity | null> {
    return this.messages.findOne({ where: { utilisateur_id: utilisateurId, id_client: idClient } });
  }

  /** Libère l'identifiant client d'un message en échec, pour que l'appareil puisse le renvoyer. */
  async libererIdClient(messageId: string): Promise<void> {
    await this.messages.update({ id: messageId }, { id_client: null });
  }

  /**
   * Conversations changées depuis le curseur (supprimées comprises, pour que l'appareil les
   * efface), de la plus ancienne à la plus récente modification. Sans curseur : les conversations
   * non supprimées.
   */
  async conversationsModifiees(utilisateurId: string, depuis: Date | null, limite: number): Promise<ConversationEntity[]> {
    const qb = this.conversations
      .createQueryBuilder('c')
      .where('c.utilisateur_id = :utilisateurId', { utilisateurId })
      .orderBy('c.mis_a_jour_a', 'ASC')
      .addOrderBy('c.id', 'ASC')
      .take(limite);
    if (depuis) {
      qb.andWhere('c.mis_a_jour_a >= :depuis', { depuis });
    } else {
      qb.andWhere('c.supprime_a IS NULL');
    }
    return qb.getMany();
  }

  /** Messages de ces conversations créés ou terminés depuis le curseur (tous sans curseur). */
  async messagesModifies(conversationIds: string[], depuis: Date | null): Promise<MessageEntity[]> {
    if (conversationIds.length === 0) return [];
    const qb = this.messages
      .createQueryBuilder('m')
      .where('m.conversation_id IN (:...conversationIds)', { conversationIds })
      .orderBy('m.cree_a', 'ASC');
    if (depuis) {
      qb.andWhere(
        new Brackets((b) => b.where('m.cree_a >= :depuis', { depuis }).orWhere('m.termine_a >= :depuis', { depuis })),
      );
    }
    return qb.getMany();
  }
}
