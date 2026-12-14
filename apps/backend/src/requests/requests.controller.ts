import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBadRequestResponse,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ApplicationsService } from './applications.service.js';
import {
  ApplicationDto,
  ApplyDto,
  InvitableProjectDto,
  InvitableQueryDto,
  InvitationDto,
  InviteDto,
  InviteResultDto,
  ProjectRequestsDto,
  RequestListQueryDto,
  RequestSummaryDto,
  RespondDto,
} from './dto/requests.dto.js';
import { InvitationsService } from './invitations.service.js';
import { statusWhere } from './request-rules.js';

const uuid = new ParseUUIDPipe({ version: '4' });
const PENDING_CONFLICTS = 'REQUEST_NOT_PENDING, REQUEST_EXPIRED, ROLE_FULL, ROLE_CLOSED, PROJECT_CONCLUDED, ALREADY_MEMBER';

/** RF-10: candidature. L'admin non partecipa ai progetti. */
@ApiTags('requests')
@ApiBearerAuth()
@Roles('STUDENTE', 'DOCENTE')
@Controller()
export class ApplicationsController {
  constructor(private readonly applications: ApplicationsService) {}

  @Post('roles/:roleId/applications')
  @ApiOperation({
    summary: 'Candidatura a un ruolo (RF-10)',
    description: 'Ruolo APERTO con posti liberi, progetto non CONCLUSO, non già nel team, nessuna candidatura in attesa sul ruolo.',
  })
  @ApiCreatedResponse({ type: ApplicationDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'MESSAGE_REQUIRED, MESSAGE_TOO_LONG' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'ROLE_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'ALREADY_APPLIED, ALREADY_MEMBER, ROLE_FULL, ROLE_CLOSED, PROJECT_CONCLUDED' })
  apply(@CurrentUser() user: AuthUser, @Param('roleId', uuid) roleId: string, @Body() dto: ApplyDto): Promise<ApplicationDto> {
    return this.applications.apply(user, roleId, dto.message);
  }

  @Post('applications/:id/withdraw')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Il candidato ritira la candidatura (solo se in attesa)' })
  @ApiOkResponse({ type: ApplicationDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'APPLICATION_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'REQUEST_NOT_PENDING, REQUEST_EXPIRED' })
  withdraw(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<ApplicationDto> {
    return this.applications.withdraw(user, id);
  }

  @Post('applications/:id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Il proprietario accetta: il candidato entra nel team',
    description: 'In transazione con il ruolo bloccato: due accettazioni sull’ultimo posto non passano entrambe.',
  })
  @ApiOkResponse({ type: ApplicationDto })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: il candidato non può accettare' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'APPLICATION_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: PENDING_CONFLICTS })
  accept(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string, @Body() dto: RespondDto): Promise<ApplicationDto> {
    return this.applications.accept(user, id, dto.message ?? null);
  }

  @Post('applications/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Il proprietario rifiuta, con messaggio facoltativo' })
  @ApiOkResponse({ type: ApplicationDto })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'APPLICATION_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'REQUEST_NOT_PENDING, REQUEST_EXPIRED' })
  reject(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string, @Body() dto: RespondDto): Promise<ApplicationDto> {
    return this.applications.reject(user, id, dto.message ?? null);
  }

  @Get('me/applications')
  @ApiOperation({ summary: 'Le mie candidature inviate (M1 "Le mie richieste")' })
  @ApiOkResponse({ type: ApplicationDto, isArray: true })
  mine(@CurrentUser() user: AuthUser, @Query() query: RequestListQueryDto): Promise<ApplicationDto[]> {
    return this.applications.mine(user, query.status);
  }

  @Get('me/received-applications')
  @ApiOperation({ summary: 'Candidature in attesa su tutti i miei progetti (Casella)' })
  @ApiOkResponse({ type: ApplicationDto, isArray: true })
  received(@CurrentUser() user: AuthUser): Promise<ApplicationDto[]> {
    return this.applications.received(user);
  }

  @Get('projects/:id/applications')
  @ApiOperation({ summary: 'Scheda Candidature del dettaglio: candidature e inviti inviati in attesa (solo il proprietario)' })
  @ApiOkResponse({ type: ProjectRequestsDto })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: i membri non vedono le candidature' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROJECT_NOT_FOUND' })
  forProject(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<ProjectRequestsDto> {
    return this.applications.forProject(user, id);
  }
}

/** RF-11: inviti. */
@ApiTags('requests')
@ApiBearerAuth()
@Roles('STUDENTE', 'DOCENTE')
@Controller()
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post('roles/:roleId/invitations')
  @ApiOperation({
    summary: 'Il proprietario invita una persona su un ruolo (RF-11)',
    description: 'Avvisi (non blocchi) in `warnings`: NON_DISPONIBILE, ALREADY_INVITED_TO_PROJECT.',
  })
  @ApiCreatedResponse({ type: InviteResultDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'USER_NOT_INVITABLE, MESSAGE_TOO_LONG' })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: non sei il proprietario' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'ROLE_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'ALREADY_INVITED, ALREADY_MEMBER, ROLE_FULL, ROLE_CLOSED, PROJECT_CONCLUDED' })
  invite(@CurrentUser() user: AuthUser, @Param('roleId', uuid) roleId: string, @Body() dto: InviteDto): Promise<InviteResultDto> {
    return this.invitations.invite(user, roleId, dto.userId, dto.message ?? null);
  }

  @Post('invitations/:id/withdraw')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Il proprietario ritira un invito in attesa' })
  @ApiOkResponse({ type: InvitationDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'INVITATION_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'REQUEST_NOT_PENDING, REQUEST_EXPIRED' })
  withdraw(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<InvitationDto> {
    return this.invitations.withdraw(user, id);
  }

  @Post('invitations/:id/accept')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'L’invitato accetta: entra nel team' })
  @ApiOkResponse({ type: InvitationDto })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: solo l’invitato risponde' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'INVITATION_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: PENDING_CONFLICTS })
  accept(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string, @Body() dto: RespondDto): Promise<InvitationDto> {
    return this.invitations.accept(user, id, dto.message ?? null);
  }

  @Post('invitations/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'L’invitato rifiuta, con messaggio facoltativo' })
  @ApiOkResponse({ type: InvitationDto })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'INVITATION_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'REQUEST_NOT_PENDING, REQUEST_EXPIRED' })
  reject(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string, @Body() dto: RespondDto): Promise<InvitationDto> {
    return this.invitations.reject(user, id, dto.message ?? null);
  }

  @Get('me/invitations/received')
  @ApiOperation({ summary: 'Inviti ricevuti (Casella)' })
  @ApiOkResponse({ type: InvitationDto, isArray: true })
  received(@CurrentUser() user: AuthUser, @Query() query: RequestListQueryDto): Promise<InvitationDto[]> {
    return this.invitations.received(user, query.status);
  }

  @Get('me/invitations/sent')
  @ApiOperation({ summary: 'Inviti inviati (M1 "Le mie richieste")' })
  @ApiOkResponse({ type: InvitationDto, isArray: true })
  sent(@CurrentUser() user: AuthUser, @Query() query: RequestListQueryDto): Promise<InvitationDto[]> {
    return this.invitations.sent(user, query.status);
  }

  @Get('me/projects/invitable')
  @ApiOperation({ summary: 'I miei progetti con ruoli aperti, per la modale "Invita nel progetto"' })
  @ApiOkResponse({ type: InvitableProjectDto, isArray: true })
  invitable(@CurrentUser() user: AuthUser, @Query() query: InvitableQueryDto): Promise<InvitableProjectDto[]> {
    return this.invitations.invitable(user, query.userId);
  }
}

/** Contatori per Casella e "Le mie richieste". */
@ApiTags('requests')
@ApiBearerAuth()
@Roles('STUDENTE', 'DOCENTE')
@Controller('me/requests')
export class RequestSummaryController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('summary')
  @ApiOperation({ summary: 'Quante richieste in attesa: inviate, ricevute, sui miei progetti' })
  @ApiOkResponse({ type: RequestSummaryDto })
  async summary(@CurrentUser() user: AuthUser): Promise<RequestSummaryDto> {
    const pending = statusWhere('IN_ATTESA');
    const [applicationsSent, invitationsSent, invitationsReceived, applicationsReceived] = await Promise.all([
      this.prisma.application.count({ where: { applicantId: user.id, ...pending } }),
      this.prisma.invitation.count({ where: { inviterId: user.id, ...pending } }),
      this.prisma.invitation.count({ where: { inviteeId: user.id, ...pending, role: { project: { deletedAt: null } } } }),
      this.prisma.application.count({ where: { ...pending, role: { project: { ownerId: user.id, deletedAt: null } } } }),
    ]);
    return { applicationsSent, invitationsSent, invitationsReceived, applicationsReceived };
  }
}
