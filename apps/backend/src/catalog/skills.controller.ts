import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import { CatalogService } from './catalog.service.js';
import { AdminSkillDto } from './dto/admin-catalog.dto.js';
import { ListSkillsQueryDto, SkillAreaDto, SkillDto } from './dto/skill.dto.js';
import { ProposeSkillDto } from './dto/skill-proposal.dto.js';
import { SkillProposalsService } from './skill-proposals.service.js';

/** Catalogo per gli utenti loggati (RF-05). */
@ApiTags('catalog')
@ApiBearerAuth()
@Controller()
export class SkillsController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly proposals: SkillProposalsService,
  ) {}

  @Get('skill-areas')
  @ApiOperation({ summary: 'Aree di competenza attive (RF-05)' })
  @ApiOkResponse({ type: SkillAreaDto, isArray: true })
  listAreas(): Promise<SkillAreaDto[]> {
    return this.catalog.listActiveSkillAreas();
  }

  @Get('skills')
  @ApiOperation({
    summary: 'Competenze del catalogo che si possono scegliere (RF-05)',
    description: 'Solo approvate, attive e di aree attive. Filtri facoltativi per area e testo.',
  })
  @ApiOkResponse({ type: SkillDto, isArray: true })
  listSkills(@Query() query: ListSkillsQueryDto): Promise<SkillDto[]> {
    return this.catalog.listSelectableSkills(query);
  }

  @Post('skills/proposals')
  @ApiOperation({
    summary: 'Propone una competenza che non è nel catalogo (RF-05)',
    description: "Resta PROPOSTA finché l'admin non la approva o la rifiuta; chi propone riceve la notifica.",
  })
  @ApiCreatedResponse({ type: AdminSkillDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'SKILL_AREA_NOT_AVAILABLE' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'SKILL_ALREADY_EXISTS o SKILL_ALREADY_PROPOSED' })
  propose(@CurrentUser() user: AuthUser, @Body() dto: ProposeSkillDto): Promise<AdminSkillDto> {
    return this.proposals.propose(user.id, dto);
  }
}
