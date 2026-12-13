import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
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
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import { CatalogAdminService, type EntryKind } from './catalog-admin.service.js';
import {
  AdminListSkillsQueryDto,
  AdminSkillDto,
  CatalogEntryDto,
  CreateCatalogEntryDto,
  CreateSkillDto,
  UpdateCatalogEntryDto,
  UpdateSkillDto,
} from './dto/admin-catalog.dto.js';
import { ApproveSkillDto, PendingCountDto, RejectSkillDto } from './dto/skill-proposal.dto.js';
import { SkillProposalsService } from './skill-proposals.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/**
 * RF-05, area admin › Cataloghi (`/admin/cataloghi`).
 * Nessuna rotta DELETE: si disattiva con `PATCH { active: false }`.
 */
@ApiTags('admin · catalogo')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'Solo admin' })
@Roles('ADMIN')
@Controller('admin')
export class AdminCatalogController {
  constructor(
    private readonly catalog: CatalogAdminService,
    private readonly proposals: SkillProposalsService,
  ) {}

  // ─── Percorsi di studio ───

  @Get('study-paths')
  @ApiOperation({ summary: 'Tutti i percorsi di studio, anche disattivati' })
  @ApiOkResponse({ type: CatalogEntryDto, isArray: true })
  listStudyPaths(): Promise<CatalogEntryDto[]> {
    return this.catalog.listEntries('study_path');
  }

  @Post('study-paths')
  @ApiOperation({ summary: 'Aggiunge un percorso di studio' })
  @ApiCreatedResponse({ type: CatalogEntryDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'NAME_ALREADY_EXISTS' })
  createStudyPath(@CurrentUser() admin: AuthUser, @Body() dto: CreateCatalogEntryDto): Promise<CatalogEntryDto> {
    return this.catalog.createEntry(admin.id, 'study_path', dto.name);
  }

  @Patch('study-paths/:id')
  @ApiOperation({ summary: 'Rinomina, disattiva o riattiva un percorso di studio' })
  @ApiOkResponse({ type: CatalogEntryDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'STUDY_PATH_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'NAME_ALREADY_EXISTS' })
  updateStudyPath(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateCatalogEntryDto,
  ): Promise<CatalogEntryDto> {
    return this.update(admin, 'study_path', id, dto);
  }

  // ─── Aree ───

  @Get('skill-areas')
  @ApiOperation({ summary: 'Tutte le aree di competenza, anche disattivate' })
  @ApiOkResponse({ type: CatalogEntryDto, isArray: true })
  listAreas(): Promise<CatalogEntryDto[]> {
    return this.catalog.listEntries('skill_area');
  }

  @Post('skill-areas')
  @ApiOperation({ summary: "Aggiunge un'area di competenza" })
  @ApiCreatedResponse({ type: CatalogEntryDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'NAME_ALREADY_EXISTS' })
  createArea(@CurrentUser() admin: AuthUser, @Body() dto: CreateCatalogEntryDto): Promise<CatalogEntryDto> {
    return this.catalog.createEntry(admin.id, 'skill_area', dto.name);
  }

  @Patch('skill-areas/:id')
  @ApiOperation({ summary: "Rinomina, disattiva o riattiva un'area" })
  @ApiOkResponse({ type: CatalogEntryDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'SKILL_AREA_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'NAME_ALREADY_EXISTS' })
  updateArea(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateCatalogEntryDto,
  ): Promise<CatalogEntryDto> {
    return this.update(admin, 'skill_area', id, dto);
  }

  // ─── Competenze ───

  @Get('skills')
  @ApiOperation({ summary: 'Competenze con stato, area e chi le ha proposte (filtri facoltativi)' })
  @ApiOkResponse({ type: AdminSkillDto, isArray: true })
  listSkills(@Query() query: AdminListSkillsQueryDto): Promise<AdminSkillDto[]> {
    return this.catalog.listSkills(query);
  }

  @Post('skills')
  @ApiOperation({ summary: 'Aggiunge una competenza, già approvata' })
  @ApiCreatedResponse({ type: AdminSkillDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'SKILL_AREA_NOT_AVAILABLE' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'NAME_ALREADY_EXISTS' })
  createSkill(@CurrentUser() admin: AuthUser, @Body() dto: CreateSkillDto): Promise<AdminSkillDto> {
    return this.catalog.createSkill(admin.id, dto);
  }

  @Patch('skills/:id')
  @ApiOperation({ summary: 'Rinomina, sposta di area, disattiva o riattiva una competenza approvata' })
  @ApiOkResponse({ type: AdminSkillDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'SKILL_AREA_NOT_AVAILABLE' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'SKILL_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'NAME_ALREADY_EXISTS o SKILL_NOT_APPROVED' })
  updateSkill(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateSkillDto,
  ): Promise<AdminSkillDto> {
    return this.catalog.updateSkill(admin.id, id, dto);
  }

  // ─── Proposte ───

  @Get('skills/proposals')
  @ApiOperation({ summary: 'Competenze proposte in attesa, dalla più vecchia' })
  @ApiOkResponse({ type: AdminSkillDto, isArray: true })
  listProposals(): Promise<AdminSkillDto[]> {
    return this.proposals.listPending();
  }

  @Get('skills/proposals/count')
  @ApiOperation({ summary: 'Numero di proposte in attesa (dashboard e menu admin)' })
  @ApiOkResponse({ type: PendingCountDto })
  countProposals(): Promise<PendingCountDto> {
    return this.proposals.countPending();
  }

  @Post('skills/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Approva una proposta, anche cambiando nome o area; notifica a chi l'ha proposta" })
  @ApiOkResponse({ type: AdminSkillDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'SKILL_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'SKILL_NOT_PENDING o NAME_ALREADY_EXISTS' })
  approve(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: ApproveSkillDto,
  ): Promise<AdminSkillDto> {
    return this.proposals.approve(admin.id, id, dto);
  }

  @Post('skills/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Rifiuta una proposta (motivo facoltativo); notifica a chi l'ha proposta" })
  @ApiOkResponse({ type: AdminSkillDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'SKILL_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'SKILL_NOT_PENDING' })
  reject(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: RejectSkillDto,
  ): Promise<AdminSkillDto> {
    return this.proposals.reject(admin.id, id, dto.reason);
  }

  private update(admin: AuthUser, kind: EntryKind, id: string, dto: UpdateCatalogEntryDto) {
    return this.catalog.updateEntry(admin.id, kind, id, dto);
  }
}
