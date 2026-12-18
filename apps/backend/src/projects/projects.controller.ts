import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiPayloadTooLargeResponse,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import { RequiredReasonDto } from '../common/reason.dto.js';
import { ChangeStatusDto, CreateProjectDto, FeedQueryDto, UpdateProjectDto } from './dto/project-input.dto.js';
import { FeedPageDto, ProjectDetailDto, ProjectLogEntryDto } from './dto/project-output.dto.js';
import { ProjectViewService } from './project-view.service.js';
import { SignedImageGuard } from '../storage/signed-url.js';
import { PROJECT_IMAGE_MAX_BYTES, ProjectsService, type UploadedImage } from './projects.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** RF-08: progetti, feed, copertina, stato, eliminazione, storico. */
@ApiTags('projects')
@ApiBearerAuth()
@Controller('projects')
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly view: ProjectViewService,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Crea un progetto con i suoi ruoli (RF-08, RF-09)',
    description: 'Solo Studente o Docente. Chi crea è il proprietario ed entra nel team (ruolo null). Almeno un ruolo.',
  })
  @ApiCreatedResponse({ type: ProjectDetailDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Dati non validi, ROLES_REQUIRED o SKILL_NOT_AVAILABLE' })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: "FORBIDDEN: l'admin non crea progetti" })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateProjectDto): Promise<ProjectDetailDto> {
    return this.projects.create(user, dto);
  }

  @Get('feed')
  @ApiOperation({
    summary: 'Feed della Home, dai più recenti (RF-08)',
    description:
      'Paginazione a cursore: passare `nextCursor` della risposta precedente. ' +
      'Progetti eliminati esclusi; quelli nascosti li vedono solo admin e proprietario.',
  })
  @ApiOkResponse({ type: FeedPageDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'INVALID_CURSOR' })
  feed(@CurrentUser() user: AuthUser, @Query() query: FeedQueryDto): Promise<FeedPageDto> {
    return this.view.feed(user, query.cursor, query.limit ?? 10);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Dettaglio di un progetto con ruoli, team e permessi di chi guarda (RF-08)',
    description: 'Eliminato: 404 per tutti tranne l’admin. Nascosto: solo admin e proprietario.',
  })
  @ApiOkResponse({ type: ProjectDetailDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROJECT_NOT_FOUND' })
  detail(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<ProjectDetailDto> {
    return this.view.detail(id, user);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Modifica titolo e descrizione (proprietario, non se CONCLUSO)' })
  @ApiOkResponse({ type: ProjectDetailDto })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: non sei il proprietario' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROJECT_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'PROJECT_CONCLUDED' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: UpdateProjectDto,
  ): Promise<ProjectDetailDto> {
    return this.projects.update(user, id, dto);
  }

  @Post(':id/image')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('image', { limits: { fileSize: PROJECT_IMAGE_MAX_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', required: ['image'], properties: { image: { type: 'string', format: 'binary' } } },
  })
  @ApiOperation({ summary: 'Carica o sostituisce la copertina: JPG, PNG o WebP fino a 5 MB (proprietario)' })
  @ApiOkResponse({ type: ProjectDetailDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'IMAGE_REQUIRED o FILE_TYPE_NOT_ALLOWED' })
  @ApiPayloadTooLargeResponse({ description: 'Immagine oltre 5 MB' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'PROJECT_CONCLUDED' })
  setImage(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @UploadedFile() file: UploadedImage | undefined,
  ): Promise<ProjectDetailDto> {
    return this.projects.setImage(user, id, file);
  }

  @Delete(':id/image')
  @ApiOperation({ summary: 'Toglie la copertina (proprietario, non se CONCLUSO)' })
  @ApiOkResponse({ type: ProjectDetailDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'PROJECT_CONCLUDED' })
  removeImage(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<ProjectDetailDto> {
    return this.projects.removeImage(user, id);
  }

  @Public()
  @UseGuards(SignedImageGuard)
  @Get(':id/image')
  @Header('Cache-Control', 'private, max-age=86400')
  @ApiOperation({
    summary: 'Copertina del progetto',
    description:
      'Il tag <img> non manda il token, quindi serve l’URL firmato (`exp`, `sig`) che arriva nelle risposte dell’API: ' +
      'senza, o scaduto, 403. Per i progetti eliminati o nascosti risponde 404.',
  })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiOkResponse({ description: 'L’immagine' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROJECT_NOT_FOUND' })
  async image(@Param('id', uuid) id: string): Promise<StreamableFile> {
    const { data, mime } = await this.projects.image(id);
    return new StreamableFile(data, { type: mime, length: data.length });
  }

  @Post(':id/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Cambia lo stato: IDEA ↔ IN_CORSO → CONCLUSO o ABBANDONATO (proprietario)',
    description:
      'CONCLUSO e ABBANDONATO sono definitivi: chiudono i ruoli e annullano candidature e inviti in attesa. ' +
      'Notifica STATO_PROGETTO_CAMBIATO ai membri, riga nello storico.',
  })
  @ApiOkResponse({ type: ProjectDetailDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'PROJECT_CONCLUDED o INVALID_STATUS_TRANSITION' })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: non sei il proprietario' })
  changeStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: ChangeStatusDto,
  ): Promise<ProjectDetailDto> {
    return this.projects.changeStatus(user, id, dto.status);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Elimina il progetto con motivazione obbligatoria (proprietario)',
    description:
      'Eliminazione logica, in qualsiasi stato. Richieste in attesa annullate; PROGETTO_ELIMINATO ai membri ' +
      'e a chi aveva richieste in attesa.',
  })
  @ApiNoContentResponse()
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'REASON_REQUIRED' })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: non sei il proprietario' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROJECT_NOT_FOUND' })
  remove(
    @CurrentUser() user: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: RequiredReasonDto,
  ): Promise<void> {
    return this.projects.remove(user, id, dto.reason);
  }

  @Get(':id/log')
  @ApiOperation({ summary: 'Storico del progetto: chi, cosa, quando, perché (membri attivi, proprietario, admin)' })
  @ApiOkResponse({ type: ProjectLogEntryDto, isArray: true })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: solo i membri attivi' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROJECT_NOT_FOUND' })
  log(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<ProjectLogEntryDto[]> {
    return this.view.log(id, user);
  }
}
