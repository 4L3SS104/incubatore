import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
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
import { AccountsService } from './accounts.service.js';
import { AuditLogQueryService } from './audit-log-query.service.js';
import { DomainsService } from './domains.service.js';
import { CreatedAccountDto, CreateUserDto, PasswordLinkDto } from './dto/accounts.dto.js';
import {
  AdminUserDto,
  AdminUsersPageDto,
  AdminUsersQueryDto,
  AuditLogPageDto,
  AuditLogQueryDto,
  ChangeRoleDto,
  CreateDomainDto,
  DomainDto,
  UpdateDomainDto,
} from './dto/management.dto.js';
import { AdminUsersService } from './users.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** RF-03, gestione degli utenti (AD3). */
@ApiTags('admin · utenti')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'Solo admin' })
@Roles('ADMIN')
@Controller('admin/users')
export class AdminUsersController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly accounts: AccountsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Tutti gli utenti, con filtri per ruolo, stato e testo; paginazione lato server' })
  @ApiOkResponse({ type: AdminUsersPageDto })
  list(@Query() query: AdminUsersQueryDto): Promise<AdminUsersPageDto> {
    return this.users.list(query);
  }

  @Post()
  @ApiOperation({
    summary: 'Crea un account già attivo',
    description: 'Risponde con un link monouso (24 ore) da consegnare alla persona, che sceglie la password. L’admin non la conosce mai.',
  })
  @ApiCreatedResponse({ type: CreatedAccountDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'EMAIL_DOMAIN_NOT_ALLOWED o dati non validi' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'EMAIL_ALREADY_REGISTERED' })
  create(@CurrentUser() admin: AuthUser, @Body() dto: CreateUserDto): Promise<CreatedAccountDto> {
    return this.accounts.create(admin.id, dto);
  }

  @Post(':id/password-link')
  @ApiOperation({
    summary: 'Crea un link monouso per scegliere una nuova password (RF-04)',
    description: 'Vale 24 ore e annulla i link precedenti. Si vede solo in questa risposta: nel database va l’hash del token.',
  })
  @ApiCreatedResponse({ type: PasswordLinkDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'CANNOT_TARGET_SELF o USER_NOT_ACTIVE' })
  passwordLink(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string): Promise<PasswordLinkDto> {
    return this.accounts.createPasswordLink(admin.id, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Elimina un account (motivazione obbligatoria, definitivo)',
    description:
      'Cancella i dati personali; al loro posto resta "Utente eliminato". I suoi progetti non finiti diventano ABBANDONATO, dagli altri team esce.',
  })
  @ApiNoContentResponse({ description: 'Account eliminato' })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED o REASON_TOO_LONG' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'CANNOT_TARGET_SELF o LAST_ADMIN' })
  remove(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string, @Body() dto: RequiredReasonDto): Promise<void> {
    return this.accounts.remove(admin.id, id, dto.reason);
  }

  @Patch(':id/role')
  @ApiOperation({
    summary: 'Cambia il ruolo (Studente, Docente, Admin)',
    description: "Non sul proprio account; deve restare almeno un admin attivo. Chi diventa admin perde le richieste in attesa.",
  })
  @ApiOkResponse({ type: AdminUserDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'CANNOT_TARGET_SELF o LAST_ADMIN' })
  changeRole(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: ChangeRoleDto,
  ): Promise<AdminUserDto> {
    return this.users.changeRole(admin.id, id, dto.role);
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Sospende un account attivo (motivazione obbligatoria)',
    description: 'Chiude subito tutte le sessioni e annulla candidature e inviti ricevuti in attesa.',
  })
  @ApiOkResponse({ type: AdminUserDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED o REASON_TOO_LONG' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'CANNOT_TARGET_SELF, LAST_ADMIN o USER_NOT_ACTIVE' })
  suspend(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: RequiredReasonDto,
  ): Promise<AdminUserDto> {
    return this.users.suspend(admin.id, id, dto.reason);
  }

  @Post(':id/reactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Riattiva un account sospeso' })
  @ApiOkResponse({ type: AdminUserDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'CANNOT_TARGET_SELF o USER_NOT_SUSPENDED' })
  reactivate(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string): Promise<AdminUserDto> {
    return this.users.reactivate(admin.id, id);
  }
}

/** RF-03, domini email ammessi alla registrazione (AD4). */
@ApiTags('admin · domini')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'Solo admin' })
@Roles('ADMIN')
@Controller('admin/domains')
export class AdminDomainsController {
  constructor(private readonly domains: DomainsService) {}

  @Get()
  @ApiOperation({ summary: 'Tutti i domini, attivi e non, con il numero di utenti registrati' })
  @ApiOkResponse({ type: DomainDto, isArray: true })
  list(): Promise<DomainDto[]> {
    return this.domains.list();
  }

  @Post()
  @ApiOperation({ summary: 'Aggiunge un dominio (attivo)' })
  @ApiCreatedResponse({ type: DomainDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'DOMAIN_INVALID' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'DOMAIN_EXISTS' })
  create(@CurrentUser() admin: AuthUser, @Body() dto: CreateDomainDto): Promise<DomainDto> {
    return this.domains.create(admin.id, dto.domain);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Attiva o disattiva un dominio (mai cancellato)' })
  @ApiOkResponse({ type: DomainDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'DOMAIN_NOT_FOUND' })
  setActive(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateDomainDto,
  ): Promise<DomainDto> {
    return this.domains.setActive(admin.id, id, dto.active);
  }
}

/** RF-03, log admin in sola lettura (AD7). */
@ApiTags('admin · log')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'Solo admin' })
@Roles('ADMIN')
@Controller('admin/audit-log')
export class AdminAuditLogController {
  constructor(private readonly log: AuditLogQueryService) {}

  @Get()
  @ApiOperation({ summary: 'Azioni degli admin, dalla più recente: filtri per admin, azione e periodo' })
  @ApiOkResponse({ type: AuditLogPageDto })
  list(@Query() query: AuditLogQueryDto): Promise<AuditLogPageDto> {
    return this.log.list(query);
  }
}
