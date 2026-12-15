import { Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiNotFoundResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import {
  NotificationDto,
  NotificationsPageDto,
  NotificationsQueryDto,
  ReadAllResultDto,
  UnreadCountDto,
} from './dto/notifications.dto.js';
import { NotificationsService } from './notifications.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** RF-15, le mie notifiche (campanella e Casella › Notifiche). Ognuno vede e segna solo le sue; anche l'admin. */
@ApiTags('notifiche')
@ApiBearerAuth()
@Controller('me/notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Le mie notifiche, dalla più recente, a pagine; con il numero di non lette' })
  @ApiOkResponse({ type: NotificationsPageDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'INVALID_CURSOR' })
  list(@CurrentUser() user: AuthUser, @Query() query: NotificationsQueryDto): Promise<NotificationsPageDto> {
    return this.notifications.list(user.id, query);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Numero di notifiche non lette (contatore della campanella)' })
  @ApiOkResponse({ type: UnreadCountDto })
  async unreadCount(@CurrentUser() user: AuthUser): Promise<UnreadCountDto> {
    return { unreadCount: await this.notifications.unreadCount(user.id) };
  }

  @Post('read-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Segna tutte le mie notifiche come lette' })
  @ApiOkResponse({ type: ReadAllResultDto })
  readAll(@CurrentUser() user: AuthUser): Promise<ReadAllResultDto> {
    return this.notifications.markAllRead(user.id);
  }

  @Post(':id/read')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Segna una notifica come letta' })
  @ApiOkResponse({ type: NotificationDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'NOTIFICATION_NOT_FOUND (anche se è di un altro)' })
  read(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<NotificationDto> {
    return this.notifications.markRead(user.id, id);
  }
}
