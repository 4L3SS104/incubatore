import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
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
import { RequiredReasonDto } from '../common/reason.dto.js';
import {
  CreateReportDto,
  ModerateContentDto,
  OptionalReasonDto,
  QueueItemDto,
  ReportCreatedDto,
  ReportDetailDto,
  ReportsQueryDto,
} from './dto/reports.dto.js';
import { ReportsAdminService } from './reports-admin.service.js';
import { ReportsService } from './reports.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** RF-16: segnalare un contenuto (progetto, profilo, prova, messaggio). L'admin non segnala. */
@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Post()
  @Roles('STUDENTE', 'DOCENTE')
  @ApiOperation({
    summary: 'Segnala un contenuto (RF-16)',
    description: 'Non il proprio; una sola segnalazione aperta per contenuto e persona. Motivo dalla lista, dettagli facoltativi.',
  })
  @ApiCreatedResponse({ type: ReportCreatedDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'TARGET_INVALID, REASON_INVALID, DETAILS_TOO_LONG' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'TARGET_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'CANNOT_REPORT_OWN o ALREADY_REPORTED' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateReportDto): Promise<ReportCreatedDto> {
    return this.reports.create(user, dto);
  }
}

/**
 * RF-16, AD6: coda delle segnalazioni e azioni dell'admin. Ogni azione chiude tutte le segnalazioni aperte
 * sullo stesso contenuto e va nel log admin; nascondi, sospendi e ripristina chiedono il motivo.
 */
@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: solo admin' })
@Controller('admin/reports')
export class AdminReportsController {
  constructor(private readonly admin: ReportsAdminService) {}

  @Get()
  @ApiOperation({ summary: 'Coda: una riga per contenuto segnalato, con quante segnalazioni ha (RF-16)' })
  @ApiOkResponse({ type: QueueItemDto, isArray: true })
  list(@Query() query: ReportsQueryDto): Promise<QueueItemDto[]> {
    return this.admin.list({ status: query.status, targetType: query.targetType });
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Dettaglio: contenuto, autore e tutte le segnalazioni (RF-16)',
    description: 'Per un messaggio della chat solo quel messaggio e i 5 precedenti, mai la chat intera.',
  })
  @ApiOkResponse({ type: ReportDetailDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'REPORT_NOT_FOUND' })
  detail(@Param('id', uuid) id: string): Promise<ReportDetailDto> {
    return this.admin.detail(id) as Promise<ReportDetailDto>;
  }

  @Post(':id/archive')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Archivia le segnalazioni sul contenuto (motivo facoltativo)' })
  @ApiNoContentResponse()
  @ApiConflictResponse({ type: ApiErrorDto, description: 'REPORT_ALREADY_HANDLED' })
  archive(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string, @Body() dto: OptionalReasonDto): Promise<void> {
    return this.admin.archive(admin.id, id, dto.reason);
  }

  @Post(':id/hide')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Nasconde il contenuto (per un profilo: solo nome e "Profilo non disponibile")' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'REPORT_ALREADY_HANDLED' })
  hide(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string, @Body() dto: RequiredReasonDto): Promise<void> {
    return this.admin.hide(admin.id, id, dto.reason);
  }

  @Post(':id/suspend-author')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: "Sospende l'autore del contenuto (come RF-03) e chiude le segnalazioni" })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'USER_NOT_ACTIVE, LAST_ADMIN o REPORT_ALREADY_HANDLED' })
  suspendAuthor(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string, @Body() dto: RequiredReasonDto): Promise<void> {
    return this.admin.suspendAuthor(admin.id, id, dto.reason);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Ripristina un contenuto nascosto' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'NOT_HIDDEN' })
  restore(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string, @Body() dto: RequiredReasonDto): Promise<void> {
    return this.admin.restore(admin.id, id, dto.reason);
  }
}

/** RF-16: l'admin nasconde o ripristina un contenuto dal suo dettaglio, anche se nessuno l'ha segnalato. */
@ApiTags('admin')
@ApiBearerAuth()
@Roles('ADMIN')
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: solo admin' })
@Controller('admin/moderation')
export class AdminModerationController {
  constructor(private readonly admin: ReportsAdminService) {}

  @Post('hide')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Nasconde un progetto, un profilo o una prova senza segnalazione (RF-16)',
    description: 'Motivo obbligatorio, scritto nel log admin. Se ci sono segnalazioni aperte sul contenuto, le chiude.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED, TARGET_INVALID' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'TARGET_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'ALREADY_HIDDEN' })
  hide(@CurrentUser() admin: AuthUser, @Body() dto: ModerateContentDto): Promise<void> {
    return this.admin.hideContent(admin.id, dto.targetType, dto.targetId, dto.reason);
  }

  @Post('restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Ripristina un progetto, un profilo o una prova nascosti (RF-16)' })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED, TARGET_INVALID' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'TARGET_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'NOT_HIDDEN' })
  restore(@CurrentUser() admin: AuthUser, @Body() dto: ModerateContentDto): Promise<void> {
    return this.admin.restoreContent(admin.id, dto.targetType, dto.targetId, dto.reason);
  }
}
