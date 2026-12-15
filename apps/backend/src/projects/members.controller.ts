import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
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
import { ApiErrorDto } from '../common/api-error.js';
import { RequiredReasonDto } from '../common/reason.dto.js';
import { TeamDto, TransferOwnershipDto } from './dto/members.dto.js';
import { MembersService } from './members.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/**
 * RF-12: gestione del team. Rimuovere, uscire e passare la proprietà chiedono sempre il motivo
 * (400 REASON_REQUIRED se manca o è di soli spazi); finiscono nello storico e mandano le notifiche.
 */
@ApiTags('projects')
@ApiBearerAuth()
@ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROJECT_NOT_FOUND o MEMBER_NOT_FOUND' })
@Controller('projects/:id')
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get('members')
  @ApiOperation({ summary: 'Team del progetto: membri attivi ed ex membri con il ruolo avuto (RF-12)' })
  @ApiOkResponse({ type: TeamDto })
  list(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<TeamDto> {
    return this.members.list(user, id);
  }

  @Delete('members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Rimuove un membro con motivazione (proprietario, RF-12)',
    description: 'Il posto si libera e il ruolo torna APERTO; il rimosso riceve MEMBRO_RIMOSSO. Nello storico: RIMOZIONE.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED' })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: non sei il proprietario' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'PROJECT_CONCLUDED o CANNOT_REMOVE_OWNER' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Param('userId', uuid) userId: string,
    @Body() dto: RequiredReasonDto,
  ): Promise<void> {
    return this.members.remove(user, id, userId, dto.reason);
  }

  @Post('leave')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Esce dal team con motivazione (membro, non il proprietario, RF-12)',
    description: 'Il posto si libera; i membri rimasti ricevono MEMBRO_USCITO. Nello storico: USCITA.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'PROJECT_CONCLUDED o CANNOT_REMOVE_OWNER (prima passa la proprietà)' })
  leave(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string, @Body() dto: RequiredReasonDto): Promise<void> {
    return this.members.leave(user, id, dto.reason);
  }

  @Post('transfer-ownership')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Passa la proprietà a un membro attivo, con motivazione (proprietario, RF-12)',
    description: 'Il vecchio proprietario resta nel team. PROPRIETA_PASSATA al nuovo proprietario e ai membri.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED o USER_REQUIRED' })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: non sei il proprietario' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'PROJECT_CONCLUDED o ALREADY_OWNER' })
  transferOwnership(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: TransferOwnershipDto,
  ): Promise<void> {
    return this.members.transferOwnership(user, id, dto.userId, dto.reason);
  }
}
