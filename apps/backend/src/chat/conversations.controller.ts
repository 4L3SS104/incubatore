import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import { ConversationsService } from './conversations.service.js';
import {
  ChatUnreadCountDto,
  ConversationDto,
  MessageDto,
  MessagesPageDto,
  MessagesQueryDto,
  OpenConversationDto,
  SendMessageDto,
} from './dto/conversations.dto.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** Chat diretta tra due persone, solo testo. L'admin non chatta. Ognuno vede solo le sue chat. */
@ApiTags('chat')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ApiErrorDto, description: "FORBIDDEN: l'admin non usa la chat" })
@Roles('STUDENTE', 'DOCENTE')
@Controller('conversations')
export class ConversationsController {
  constructor(private readonly conversations: ConversationsService) {}

  @Get()
  @ApiOperation({ summary: 'Le mie chat con almeno un messaggio, dalla più recente, con i non letti' })
  @ApiOkResponse({ type: ConversationDto, isArray: true })
  list(@CurrentUser() user: AuthUser): Promise<ConversationDto[]> {
    return this.conversations.list(user.id);
  }

  @Get('unread-count')
  @ApiOperation({ summary: "Quante chat hanno messaggi non letti (contatore sull'icona Chat)" })
  @ApiOkResponse({ type: ChatUnreadCountDto })
  async unreadCount(@CurrentUser() user: AuthUser): Promise<ChatUnreadCountDto> {
    return { unreadCount: await this.conversations.unreadCount(user.id) };
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Apre la chat con una persona (o quella che esiste già: una per coppia)' })
  @ApiOkResponse({ type: ConversationDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'CHAT_SELF' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'CHAT_USER_NOT_FOUND: non esiste, è un admin o non è attiva' })
  open(@CurrentUser() user: AuthUser, @Body() dto: OpenConversationDto): Promise<ConversationDto> {
    return this.conversations.open(user.id, dto.userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Una mia chat' })
  @ApiOkResponse({ type: ConversationDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'CONVERSATION_NOT_FOUND (anche se è di altri)' })
  get(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<ConversationDto> {
    return this.conversations.get(user.id, id);
  }

  @Get(':id/messages')
  @ApiOperation({ summary: 'Messaggi della chat: gli ultimi 30, i precedenti con il cursore' })
  @ApiOkResponse({ type: MessagesPageDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'INVALID_CURSOR' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'CONVERSATION_NOT_FOUND' })
  messages(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Query() query: MessagesQueryDto,
  ): Promise<MessagesPageDto> {
    return this.conversations.messages(user.id, id, query);
  }

  @Post(':id/messages')
  @ApiOperation({ summary: 'Invia un messaggio di testo (1–2000 caratteri); arriva in tempo reale con il WebSocket' })
  @ApiOkResponse({ type: MessageDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'CONVERSATION_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: "CHAT_USER_NOT_ACTIVE: l'altra persona è sospesa" })
  send(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string, @Body() dto: SendMessageDto): Promise<MessageDto> {
    return this.conversations.send(user.id, id, dto.body);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Segna la chat come letta fino a ora' })
  @ApiNoContentResponse()
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'CONVERSATION_NOT_FOUND' })
  read(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<void> {
    return this.conversations.markRead(user.id, id);
  }
}
