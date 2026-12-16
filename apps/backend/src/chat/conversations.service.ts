import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { toUserChip, userChipSelect } from '../profile/user-chip.js';
import { decodeCursor, encodeCursor } from '../projects/project-rules.js';
import { ChatGateway } from './chat.gateway.js';
import type { ConversationDto, MessageDto, MessagesPageDto } from './dto/conversations.dto.js';

export const MESSAGES_PAGE_SIZE = 30;

const messageSelect = {
  id: true,
  conversationId: true,
  senderId: true,
  body: true,
  deletedAt: true,
  hiddenAt: true,
  createdAt: true,
} satisfies Prisma.MessageSelect;

const conversationSelect = {
  id: true,
  lastMessageAt: true,
  participants: { select: { userId: true, lastReadAt: true, user: { select: { ...userChipSelect, status: true } } } },
  messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1, select: messageSelect },
} satisfies Prisma.ConversationSelect;

type MessageRow = Prisma.MessageGetPayload<{ select: typeof messageSelect }>;
type ConversationRow = Prisma.ConversationGetPayload<{ select: typeof conversationSelect }>;

const notFound = () => apiError(HttpStatus.NOT_FOUND, 'CONVERSATION_NOT_FOUND', 'Chat non trovata');

/** Messaggi dell'altra persona arrivati dopo la mia ultima lettura. */
const unreadWhere = (conversationId: string, userId: string, lastReadAt: Date | null): Prisma.MessageWhereInput => ({
  conversationId,
  senderId: { not: userId },
  createdAt: { gt: lastReadAt ?? new Date(0) },
});

/**
 * Chat diretta tra due persone, solo testo (extra "chat base").
 * Una chat per coppia (`directKey`). L'admin non chatta: il controller ammette solo Studente e Docente.
 * I messaggi si inviano con l'API; il WebSocket (`ChatGateway`) li consegna in tempo reale a tutti e due.
 */
@Injectable()
export class ConversationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: ChatGateway,
  ) {}

  /** Apre la chat con una persona attiva (Studente o Docente), o quella che c'è già. */
  async open(userId: string, otherId: string): Promise<ConversationDto> {
    if (otherId === userId) throw apiError(HttpStatus.BAD_REQUEST, 'CHAT_SELF', 'Non puoi scrivere a te stesso');
    const other = await this.prisma.user.findUnique({ where: { id: otherId }, select: { role: true, status: true } });
    if (!other || other.role === 'ADMIN' || other.status !== 'ATTIVO') {
      throw apiError(HttpStatus.NOT_FOUND, 'CHAT_USER_NOT_FOUND', 'Persona non trovata');
    }
    const directKey = [userId, otherId].sort().join('_');
    const { id } = await this.prisma.conversation.upsert({
      where: { directKey },
      update: {},
      create: { directKey, participants: { create: [{ userId }, { userId: otherId }] } },
      select: { id: true },
    });
    return this.get(userId, id);
  }

  /** Le mie chat con almeno un messaggio, dalla più recente. */
  async list(userId: string): Promise<ConversationDto[]> {
    const rows = await this.prisma.conversation.findMany({
      where: { participants: { some: { userId } }, lastMessageAt: { not: null } },
      orderBy: { lastMessageAt: 'desc' },
      select: conversationSelect,
    });
    return Promise.all(rows.map((row) => this.toConversation(row, userId)));
  }

  async get(userId: string, id: string): Promise<ConversationDto> {
    const row = await this.prisma.conversation.findFirst({
      where: { id, participants: { some: { userId } } },
      select: conversationSelect,
    });
    if (!row) throw notFound();
    return this.toConversation(row, userId);
  }

  /** Contatore sull'icona Chat: quante chat hanno messaggi non letti. */
  async unreadCount(userId: string): Promise<number> {
    const mine = await this.prisma.conversationParticipant.findMany({
      where: { userId },
      select: { conversationId: true, lastReadAt: true },
    });
    const unread = await Promise.all(
      mine.map((p) =>
        this.prisma.message.findFirst({ where: unreadWhere(p.conversationId, userId, p.lastReadAt), select: { id: true } }),
      ),
    );
    return unread.filter(Boolean).length;
  }

  /** Ultimi messaggi (30), dal più vecchio al più nuovo; con il cursore, quelli prima. */
  async messages(userId: string, id: string, query: { cursor?: string; limit?: number }): Promise<MessagesPageDto> {
    await this.assertParticipant(userId, id);
    const limit = query.limit ?? MESSAGES_PAGE_SIZE;
    const before = query.cursor ? decodeCursor(query.cursor) : null;
    const rows = await this.prisma.message.findMany({
      where: {
        conversationId: id,
        ...(before
          ? { OR: [{ createdAt: { lt: before.createdAt } }, { createdAt: before.createdAt, id: { lt: before.id } }] }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: messageSelect,
    });
    const page = rows.slice(0, limit);
    const oldest = page[page.length - 1];
    return {
      items: page.reverse().map(toMessage),
      nextCursor: rows.length > limit && oldest ? encodeCursor(oldest.createdAt, oldest.id) : null,
    };
  }

  /** Invia un messaggio di testo (già senza spazi ai lati, 1–2000 caratteri: lo controlla il DTO). */
  async send(userId: string, id: string, body: string): Promise<MessageDto> {
    await this.assertParticipant(userId, id);
    const others = await this.prisma.conversationParticipant.findMany({
      where: { conversationId: id, userId: { not: userId } },
      select: { userId: true, user: { select: { status: true } } },
    });
    if (others.some((p) => p.user.status !== 'ATTIVO')) {
      throw apiError(HttpStatus.CONFLICT, 'CHAT_USER_NOT_ACTIVE', 'Non puoi più scrivere a questa persona');
    }
    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({ data: { conversationId: id, senderId: userId, body }, select: messageSelect });
      await tx.conversation.update({ where: { id }, data: { lastMessageAt: created.createdAt } });
      // Chi scrive ha letto tutto fino al suo messaggio.
      await tx.conversationParticipant.updateMany({ where: { conversationId: id, userId }, data: { lastReadAt: created.createdAt } });
      return toMessage(created);
    });
    this.gateway.emitToUsers([userId, ...others.map((p) => p.userId)], 'message:new', message);
    return message;
  }

  async markRead(userId: string, id: string): Promise<void> {
    const { count } = await this.prisma.conversationParticipant.updateMany({
      where: { conversationId: id, userId },
      data: { lastReadAt: new Date() },
    });
    if (count === 0) throw notFound();
  }

  private async assertParticipant(userId: string, conversationId: string): Promise<void> {
    const found = await this.prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId, userId } },
      select: { userId: true },
    });
    if (!found) throw notFound();
  }

  private async toConversation(row: ConversationRow, userId: string): Promise<ConversationDto> {
    const me = row.participants.find((p) => p.userId === userId);
    const other = row.participants.find((p) => p.userId !== userId);
    if (!me || !other) throw notFound();
    const unreadCount = await this.prisma.message.count({ where: unreadWhere(row.id, userId, me.lastReadAt) });
    const last = row.messages[0];
    return {
      id: row.id,
      other: toUserChip(other.user),
      canWrite: other.user.status === 'ATTIVO',
      unreadCount,
      lastMessage: last ? toMessage(last) : null,
      lastMessageAt: row.lastMessageAt?.toISOString() ?? null,
    };
  }
}

function toMessage(row: MessageRow): MessageDto {
  const status = row.hiddenAt ? 'NASCOSTO' : row.deletedAt ? 'ELIMINATO' : 'VISIBILE';
  return {
    id: row.id,
    conversationId: row.conversationId,
    senderId: row.senderId,
    body: status === 'VISIBILE' ? row.body : null,
    status,
    createdAt: row.createdAt.toISOString(),
  };
}
