import { Body, Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import { CreateRoleDto, UpdateRoleDto } from './dto/project-input.dto.js';
import { ProjectDetailDto } from './dto/project-output.dto.js';
import { ProjectRolesService } from './project-roles.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** RF-09: ruoli ricercati e posti. Solo il proprietario, mai su un progetto CONCLUSO. Rispondono con il dettaglio aggiornato. */
@ApiTags('projects')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: non sei il proprietario' })
@ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROJECT_NOT_FOUND o ROLE_NOT_FOUND' })
@Controller('projects/:id/roles')
export class ProjectRolesController {
  constructor(private readonly roles: ProjectRolesService) {}

  @Post()
  @ApiOperation({ summary: 'Aggiunge un ruolo (RF-09)' })
  @ApiCreatedResponse({ type: ProjectDetailDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'SKILL_NOT_AVAILABLE o TOO_MANY_ROLES' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'PROJECT_CONCLUDED' })
  add(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string, @Body() dto: CreateRoleDto): Promise<ProjectDetailDto> {
    return this.roles.add(user, id, dto);
  }

  @Patch(':roleId')
  @ApiOperation({
    summary: 'Modifica titolo, descrizione, posti e competenze di un ruolo (RF-09)',
    description:
      'I posti non scendono sotto quelli occupati; ogni cambio posti va nello storico (POSTI_MODIFICATI). ' +
      'Se i posti finiscono il ruolo si chiude da solo e le richieste in attesa vengono annullate.',
  })
  @ApiOkResponse({ type: ProjectDetailDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'SEATS_BELOW_TAKEN o SKILL_NOT_AVAILABLE' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'PROJECT_CONCLUDED' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Param('roleId', uuid) roleId: string,
    @Body() dto: UpdateRoleDto,
  ): Promise<ProjectDetailDto> {
    return this.roles.update(user, id, roleId, dto);
  }

  @Post(':roleId/close')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Chiude il ruolo a mano: candidature e inviti in attesa vengono annullati (RF-09)' })
  @ApiOkResponse({ type: ProjectDetailDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'ROLE_ALREADY_CLOSED o PROJECT_CONCLUDED' })
  close(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Param('roleId', uuid) roleId: string,
  ): Promise<ProjectDetailDto> {
    return this.roles.close(user, id, roleId);
  }

  @Post(':roleId/reopen')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Riapre il ruolo, se ha posti liberi (RF-09)' })
  @ApiOkResponse({ type: ProjectDetailDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'ROLE_ALREADY_OPEN, ROLE_FULL o PROJECT_CONCLUDED' })
  reopen(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Param('roleId', uuid) roleId: string,
  ): Promise<ProjectDetailDto> {
    return this.roles.reopen(user, id, roleId);
  }
}
