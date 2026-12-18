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
  Put,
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
  type ApiBodyOptions,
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
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import { IMAGE_MAX_BYTES, type UploadedImage } from '../storage/image-upload.js';
import {
  AvailabilityDto,
  OnboardingDto,
  ProfileDto,
  ProfileProjectDto,
  ProofInputDto,
  SetSkillDto,
  UpdateProfileDto,
  UpdateProofDto,
} from './dto/profile.dto.js';
import { MySkillsService } from './my-skills.service.js';
import { SignedImageGuard } from '../storage/signed-url.js';
import { ProfileService } from './profile.service.js';

const uuid = new ParseUUIDPipe({ version: '4' });
const imageUpload = FileInterceptor('image', { limits: { fileSize: IMAGE_MAX_BYTES, files: 1 } });
const imageBody: ApiBodyOptions = {
  schema: { type: 'object', required: ['image'], properties: { image: { type: 'string', format: 'binary' } } },
};

/** RF-06: profili degli altri (3 schede). */
@ApiTags('profile')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly profiles: ProfileService) {}

  @Get(':id')
  @ApiOperation({
    summary: 'Profilo di una persona (RF-06, RF-07)',
    description:
      'Email solo per sé e per l’admin. Profilo nascosto: per gli altri solo nome e ruolo. ' +
      'Disponibilità effettiva (DA_AGGIORNARE se "fino al" è passato).',
  })
  @ApiOkResponse({ type: ProfileDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  profile(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<ProfileDto> {
    return this.profiles.profile(id, user);
  }

  @Get(':id/projects')
  @ApiOperation({ summary: 'Scheda Progetti: progetti di cui è o è stato membro, con il ruolo avuto' })
  @ApiOkResponse({ type: ProfileProjectDto, isArray: true })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  projects(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<ProfileProjectDto[]> {
    return this.profiles.projects(id, user);
  }

  @Get(':id/proposals')
  @ApiOperation({ summary: 'Scheda Proposte: progetti creati dalla persona e ancora aperti' })
  @ApiOkResponse({ type: ProfileProjectDto, isArray: true })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  proposals(@CurrentUser() user: AuthUser, @Param('id', uuid) id: string): Promise<ProfileProjectDto[]> {
    return this.profiles.proposals(id, user);
  }
}

/** Immagini per `<img>`: senza login, perché il tag non manda il token. Nomi dei file = UUID. */
@ApiTags('profile')
@Controller()
export class ProfileMediaController {
  constructor(
    private readonly profiles: ProfileService,
    private readonly skills: MySkillsService,
  ) {}

  @Public()
  @UseGuards(SignedImageGuard)
  @Get('users/:id/avatar')
  @Header('Cache-Control', 'private, max-age=86400')
  @ApiOperation({ summary: 'Avatar (404 se manca o se il profilo è nascosto)' })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiOkResponse({ description: 'L’immagine' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  async avatar(@Param('id', uuid) id: string): Promise<StreamableFile> {
    const { data, mime } = await this.profiles.avatar(id);
    return new StreamableFile(data, { type: mime, length: data.length });
  }

  @Public()
  @UseGuards(SignedImageGuard)
  @Get('proofs/:id/image')
  @Header('Cache-Control', 'private, max-age=86400')
  @ApiOperation({ summary: 'Immagine di una prova (404 se la prova o il profilo sono nascosti)' })
  @ApiProduces('image/jpeg', 'image/png', 'image/webp')
  @ApiOkResponse({ description: 'L’immagine' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROOF_NOT_FOUND' })
  async proofImage(@Param('id', uuid) id: string): Promise<StreamableFile> {
    const { data, mime } = await this.skills.proofImage(id);
    return new StreamableFile(data, { type: mime, length: data.length });
  }
}

/**
 * RF-06/07: il mio profilo. Dati e avatar anche per l'admin; competenze, prove, onboarding
 * e disponibilità solo per Studente e Docente (l'admin non partecipa ai progetti). **[DA CONFERMARE]**
 */
@ApiTags('profile')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(
    private readonly profiles: ProfileService,
    private readonly skills: MySkillsService,
  ) {}

  @Get('profile')
  @ApiOperation({ summary: 'Il mio profilo completo (anche se nascosto dalla moderazione)' })
  @ApiOkResponse({ type: ProfileDto })
  me(@CurrentUser() user: AuthUser): Promise<ProfileDto> {
    return this.profiles.profile(user.id, user);
  }

  @Patch('profile')
  @ApiOperation({ summary: 'Dati base: nome, cognome, bio, percorso di studio' })
  @ApiOkResponse({ type: ProfileDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'STUDY_PATH_NOT_AVAILABLE' })
  update(@CurrentUser() user: AuthUser, @Body() dto: UpdateProfileDto): Promise<ProfileDto> {
    return this.profiles.update(user, dto);
  }

  @Post('avatar')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(imageUpload)
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOperation({ summary: 'Carica l’avatar: JPG, PNG o WebP fino a 5 MB' })
  @ApiOkResponse({ type: ProfileDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'IMAGE_REQUIRED o FILE_TYPE_NOT_ALLOWED' })
  @ApiPayloadTooLargeResponse({ description: 'Immagine oltre 5 MB' })
  setAvatar(@CurrentUser() user: AuthUser, @UploadedFile() file: UploadedImage | undefined): Promise<ProfileDto> {
    return this.profiles.setAvatar(user, file);
  }

  @Delete('avatar')
  @ApiOperation({ summary: 'Toglie l’avatar' })
  @ApiOkResponse({ type: ProfileDto })
  removeAvatar(@CurrentUser() user: AuthUser): Promise<ProfileDto> {
    return this.profiles.removeAvatar(user);
  }

  @Patch('availability')
  @Roles('STUDENTE', 'DOCENTE')
  @ApiOperation({
    summary: 'Disponibilità a semaforo (RF-07)',
    description: '"Fino al" nel futuro (max 1 anno): alla scadenza lo stato torna DA_AGGIORNARE da solo. Ore 1–40.',
  })
  @ApiOkResponse({ type: ProfileDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'UNTIL_IN_PAST, UNTIL_TOO_FAR, HOURS_INVALID' })
  @ApiForbiddenResponse({ type: ApiErrorDto, description: 'FORBIDDEN: l’admin non ha disponibilità' })
  availability(@CurrentUser() user: AuthUser, @Body() dto: AvailabilityDto): Promise<ProfileDto> {
    return this.profiles.updateAvailability(user, dto);
  }

  @Post('onboarding')
  @HttpCode(HttpStatus.OK)
  @Roles('STUDENTE', 'DOCENTE')
  @ApiOperation({
    summary: 'Completa l’onboarding: percorso, competenze con livello, disponibilità facoltativa',
    description: 'Le competenze si aggiungono a quelle già nel profilo. Si può rifare.',
  })
  @ApiOkResponse({ type: ProfileDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'SKILL_NOT_AVAILABLE, STUDY_PATH_NOT_AVAILABLE' })
  onboarding(@CurrentUser() user: AuthUser, @Body() dto: OnboardingDto): Promise<ProfileDto> {
    return this.profiles.completeOnboarding(user, dto);
  }

  @Post('onboarding/skip')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles('STUDENTE', 'DOCENTE')
  @ApiOperation({ summary: 'Salta l’onboarding: non si ripropone ai login successivi' })
  @ApiNoContentResponse()
  skip(@CurrentUser() user: AuthUser): Promise<void> {
    return this.profiles.skipOnboarding(user);
  }

  @Put('skills/:skillId')
  @Roles('STUDENTE', 'DOCENTE')
  @ApiOperation({ summary: 'Aggiunge una competenza del catalogo o ne cambia il livello' })
  @ApiOkResponse({ type: ProfileDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'SKILL_NOT_AVAILABLE' })
  setSkill(
    @CurrentUser() user: AuthUser,
    @Param('skillId', uuid) skillId: string,
    @Body() dto: SetSkillDto,
  ): Promise<ProfileDto> {
    return this.skills.setSkill(user, skillId, dto);
  }

  @Delete('skills/:skillId')
  @Roles('STUDENTE', 'DOCENTE')
  @ApiOperation({ summary: 'Toglie una competenza e le sue prove' })
  @ApiOkResponse({ type: ProfileDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'SKILL_NOT_IN_PROFILE' })
  removeSkill(@CurrentUser() user: AuthUser, @Param('skillId', uuid) skillId: string): Promise<ProfileDto> {
    return this.skills.removeSkill(user, skillId);
  }

  @Post('skills/:skillId/proofs')
  @Roles('STUDENTE', 'DOCENTE')
  @ApiOperation({ summary: 'Aggiunge una prova (titolo, link facoltativo): massimo 3 per competenza' })
  @ApiCreatedResponse({ type: ProfileDto })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'TOO_MANY_PROOFS' })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'SKILL_NOT_IN_PROFILE' })
  addProof(
    @CurrentUser() user: AuthUser,
    @Param('skillId', uuid) skillId: string,
    @Body() dto: ProofInputDto,
  ): Promise<ProfileDto> {
    return this.skills.addProof(user, skillId, dto);
  }

  @Patch('proofs/:proofId')
  @Roles('STUDENTE', 'DOCENTE')
  @ApiOperation({ summary: 'Modifica titolo o link di una mia prova' })
  @ApiOkResponse({ type: ProfileDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROOF_NOT_FOUND' })
  updateProof(
    @CurrentUser() user: AuthUser,
    @Param('proofId', uuid) proofId: string,
    @Body() dto: UpdateProofDto,
  ): Promise<ProfileDto> {
    return this.skills.updateProof(user, proofId, dto);
  }

  @Delete('proofs/:proofId')
  @Roles('STUDENTE', 'DOCENTE')
  @ApiOperation({ summary: 'Elimina una mia prova' })
  @ApiOkResponse({ type: ProfileDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'PROOF_NOT_FOUND' })
  removeProof(@CurrentUser() user: AuthUser, @Param('proofId', uuid) proofId: string): Promise<ProfileDto> {
    return this.skills.removeProof(user, proofId);
  }

  @Post('proofs/:proofId/image')
  @HttpCode(HttpStatus.OK)
  @Roles('STUDENTE', 'DOCENTE')
  @UseInterceptors(imageUpload)
  @ApiConsumes('multipart/form-data')
  @ApiBody(imageBody)
  @ApiOperation({ summary: 'Immagine della prova: JPG, PNG o WebP fino a 5 MB' })
  @ApiOkResponse({ type: ProfileDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'IMAGE_REQUIRED o FILE_TYPE_NOT_ALLOWED' })
  @ApiPayloadTooLargeResponse({ description: 'Immagine oltre 5 MB' })
  setProofImage(
    @CurrentUser() user: AuthUser,
    @Param('proofId', uuid) proofId: string,
    @UploadedFile() file: UploadedImage | undefined,
  ): Promise<ProfileDto> {
    return this.skills.setProofImage(user, proofId, file);
  }

  @Delete('proofs/:proofId/image')
  @Roles('STUDENTE', 'DOCENTE')
  @ApiOperation({ summary: 'Toglie l’immagine della prova' })
  @ApiOkResponse({ type: ProfileDto })
  removeProofImage(@CurrentUser() user: AuthUser, @Param('proofId', uuid) proofId: string): Promise<ProfileDto> {
    return this.skills.removeProofImage(user, proofId);
  }
}
