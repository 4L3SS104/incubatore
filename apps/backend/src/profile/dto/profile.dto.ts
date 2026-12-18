import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Availability, AvailabilityPurpose, ContributionType, ProjectStatus, SkillLevel, UserRole } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDate,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);

export const PROFILE_LIMITS = { nameMax: 60, bioMax: 500, proofsPerSkill: 3, proofTitleMax: 100, urlMax: 500, studyYearMax: 3, links: 5, linkLabelMax: 40 } as const;

// ─── Uscita ───

export class StudyPathRefDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Web Developer' })
  name: string;
}

/** Link esterno del profilo (portfolio, GitHub…): stessa forma in entrata e in uscita. */
export class ProfileLinkDto {
  @ApiProperty({ example: 'GitHub', maxLength: PROFILE_LIMITS.linkLabelMax })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'LINK_LABEL_REQUIRED' })
  @MaxLength(PROFILE_LIMITS.linkLabelMax)
  label: string;

  @ApiProperty({ example: 'https://github.com/giulia', description: 'Solo http o https', maxLength: PROFILE_LIMITS.urlMax })
  @Transform(trim)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'URL_INVALID' })
  @MaxLength(PROFILE_LIMITS.urlMax)
  url: string;
}

export class SkillProofDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Portfolio in Vue' })
  title: string;

  @ApiProperty({ nullable: true, type: String, example: 'https://github.com/…' })
  url: string | null;

  @ApiProperty({ nullable: true, type: String })
  imageUrl: string | null;

  @ApiProperty({ description: 'Nascosta dalla moderazione: la vede solo l’admin' })
  hidden: boolean;
}

export class ProfileSkillDto {
  @ApiProperty({ format: 'uuid' })
  skillId: string;

  @ApiProperty({ example: 'Vue' })
  name: string;

  @ApiProperty({ type: StudyPathRefDto, description: 'Area della competenza' })
  area: StudyPathRefDto;

  @ApiProperty({ enum: SkillLevel })
  level: SkillLevel;

  @ApiProperty({ description: 'Badge "dimostrata": almeno una prova visibile' })
  proven: boolean;

  @ApiProperty({ type: SkillProofDto, isArray: true, description: '0–3 prove' })
  proofs: SkillProofDto[];
}

export class ProfileCountsDto {
  @ApiProperty()
  skills: number;

  @ApiProperty({ description: 'Progetti di cui è o è stato membro' })
  projects: number;

  @ApiProperty({ description: 'Progetti creati e ancora allo stato di IDEA' })
  proposals: number;
}

export class ProfileDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  firstName: string;

  @ApiProperty()
  lastName: string;

  @ApiProperty({ enum: UserRole })
  role: UserRole;

  @ApiProperty({ nullable: true, type: String, description: 'Solo per sé stessi e per l’admin' })
  email: string | null;

  @ApiProperty({ nullable: true, type: String })
  avatarUrl: string | null;

  @ApiProperty({ nullable: true, type: String })
  bio: string | null;

  @ApiProperty({ type: StudyPathRefDto, nullable: true })
  studyPath: StudyPathRefDto | null;

  @ApiProperty({ nullable: true, type: Number, example: 2, description: 'Anno di corso' })
  studyYear: number | null;

  @ApiProperty({ type: ProfileLinkDto, isArray: true, description: 'Link esterni, nell’ordine scelto dalla persona' })
  links: ProfileLinkDto[];

  @ApiProperty({ enum: Availability, description: 'Effettiva: DA_AGGIORNARE se "fino al" è passato' })
  availability: Availability;

  @ApiProperty({ nullable: true, type: String, description: 'UTC ISO 8601; null se scaduta o senza scadenza' })
  availableUntil: string | null;

  @ApiProperty({ nullable: true, type: Number })
  hoursPerWeek: number | null;

  @ApiProperty({ enum: AvailabilityPurpose, isArray: true })
  availabilityPurposes: AvailabilityPurpose[];

  @ApiProperty({ enum: ContributionType, isArray: true, description: 'Tipo di contributo offerto (RF-07)' })
  contributionTypes: ContributionType[];

  @ApiProperty({ type: ProfileSkillDto, isArray: true })
  skills: ProfileSkillDto[];

  @ApiProperty({ type: ProfileCountsDto })
  counts: ProfileCountsDto;

  @ApiProperty({ description: 'Il profilo è di chi guarda' })
  isMe: boolean;

  @ApiProperty({
    description:
      'Profilo nascosto dalla moderazione. Per gli altri utenti restano solo nome e ruolo ("Profilo non disponibile"); ' +
      'la persona stessa e l’admin lo vedono intero.',
  })
  hidden: boolean;

  @ApiProperty({ nullable: true, type: String, description: 'null = onboarding da fare' })
  onboardingDoneAt: string | null;
}

export class ProfileProjectDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ enum: ProjectStatus })
  status: ProjectStatus;

  @ApiProperty({ nullable: true, type: String })
  imageUrl: string | null;

  @ApiProperty({ nullable: true, type: String, description: 'Ruolo avuto; null per il proprietario fondatore' })
  roleTitle: string | null;

  @ApiProperty()
  isOwner: boolean;

  @ApiProperty({ description: 'Ancora nel team' })
  current: boolean;

  @ApiProperty()
  joinedAt: string;

  @ApiProperty({ nullable: true, type: String })
  leftAt: string | null;
}

// ─── Entrata ───

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Giulia', maxLength: PROFILE_LIMITS.nameMax })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'NAME_REQUIRED' })
  @MaxLength(PROFILE_LIMITS.nameMax)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Bianchi', maxLength: PROFILE_LIMITS.nameMax })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'NAME_REQUIRED' })
  @MaxLength(PROFILE_LIMITS.nameMax)
  lastName?: string;

  @ApiPropertyOptional({ nullable: true, maxLength: PROFILE_LIMITS.bioMax })
  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(PROFILE_LIMITS.bioMax)
  bio?: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'null = nessun percorso' })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsUUID()
  studyPathId?: string | null;

  @ApiPropertyOptional({ nullable: true, minimum: 1, maximum: PROFILE_LIMITS.studyYearMax, description: 'Anno di corso; null = non indicato' })
  @IsOptional()
  @IsInt({ message: 'STUDY_YEAR_INVALID' })
  @Min(1, { message: 'STUDY_YEAR_INVALID' })
  @Max(PROFILE_LIMITS.studyYearMax, { message: 'STUDY_YEAR_INVALID' })
  studyYear?: number | null;

  @ApiPropertyOptional({ type: ProfileLinkDto, isArray: true, description: 'Sostituisce tutti i link del profilo' })
  @ValidateIf((_o, v) => v !== undefined)
  @IsArray()
  @ArrayMaxSize(PROFILE_LIMITS.links, { message: 'TOO_MANY_LINKS' })
  @ValidateNested({ each: true })
  @Type(() => ProfileLinkDto)
  links?: ProfileLinkDto[];
}

export class SetSkillDto {
  @ApiProperty({ enum: SkillLevel })
  @IsEnum(SkillLevel)
  level: SkillLevel;
}

export class ProofInputDto {
  @ApiProperty({ example: 'Portfolio in Vue', maxLength: PROFILE_LIMITS.proofTitleMax })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'PROOF_TITLE_REQUIRED' })
  @MaxLength(PROFILE_LIMITS.proofTitleMax)
  title: string;

  @ApiPropertyOptional({ nullable: true, example: 'https://github.com/giulia/portfolio' })
  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_o, v) => v !== null)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'URL_INVALID' })
  @MaxLength(PROFILE_LIMITS.urlMax)
  url?: string | null;
}

export class UpdateProofDto {
  @ApiPropertyOptional({ maxLength: PROFILE_LIMITS.proofTitleMax })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'PROOF_TITLE_REQUIRED' })
  @MaxLength(PROFILE_LIMITS.proofTitleMax)
  title?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform(trimOrNull)
  @ValidateIf((_o, v) => v !== null)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'URL_INVALID' })
  @MaxLength(PROFILE_LIMITS.urlMax)
  url?: string | null;
}

/** Stati che si possono scegliere: DA_AGGIORNARE lo mette solo il sistema. */
export const CHOOSABLE_AVAILABILITY = ['DISPONIBILE', 'POCO_DISPONIBILE', 'NON_DISPONIBILE'] as const;

export class AvailabilityDto {
  @ApiProperty({ enum: CHOOSABLE_AVAILABILITY })
  @IsIn(CHOOSABLE_AVAILABILITY)
  availability: (typeof CHOOSABLE_AVAILABILITY)[number];

  @ApiPropertyOptional({
    nullable: true,
    type: String,
    format: 'date-time',
    description: '"Fino al": data futura (max 1 anno). Alla scadenza lo stato diventa DA_AGGIORNARE. null = senza scadenza',
  })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @Type(() => Date)
  @IsDate({ message: 'UNTIL_INVALID' })
  until?: Date | null;

  @ApiPropertyOptional({ nullable: true, minimum: 1, maximum: 40 })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsInt({ message: 'HOURS_INVALID' })
  @Min(1, { message: 'HOURS_INVALID' })
  @Max(40, { message: 'HOURS_INVALID' })
  hoursPerWeek?: number | null;

  @ApiProperty({ enum: AvailabilityPurpose, isArray: true })
  @IsArray()
  @ArrayUnique()
  @IsEnum(AvailabilityPurpose, { each: true })
  purposes: AvailabilityPurpose[];

  @ApiPropertyOptional({ enum: ContributionType, isArray: true, default: [], description: 'Tipo di contributo offerto; se manca, nessuno' })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsEnum(ContributionType, { each: true })
  contributions?: ContributionType[];
}

export class OnboardingSkillDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  skillId: string;

  @ApiProperty({ enum: SkillLevel })
  @IsEnum(SkillLevel)
  level: SkillLevel;
}

export class OnboardingDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  @IsOptional()
  @ValidateIf((_o, v) => v !== null)
  @IsUUID()
  studyPathId?: string | null;

  @ApiProperty({ type: OnboardingSkillDto, isArray: true, description: 'Si aggiungono a quelle già nel profilo (o ne cambiano il livello)' })
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique((s: OnboardingSkillDto) => s?.skillId, { message: 'DUPLICATE_SKILL' })
  @ValidateNested({ each: true })
  @Type(() => OnboardingSkillDto)
  skills: OnboardingSkillDto[];

  @ApiPropertyOptional({ type: AvailabilityDto, description: 'Facoltativa, in fondo all’onboarding' })
  @IsOptional()
  @ValidateNested()
  @Type(() => AvailabilityDto)
  availability?: AvailabilityDto;
}
