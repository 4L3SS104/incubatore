import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ProjectStatus, RequestStatus, SkillLevel } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { UserChipDto } from '../../projects/dto/project-output.dto.js';

export const REQUEST_LIMITS = { messageMax: 1000, responseMax: 500 } as const;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);

// ─── Entrata ───

export class ApplyDto {
  @ApiProperty({ example: 'Ho fatto due prototipi in Figma, mi piacerebbe dare una mano.', maxLength: REQUEST_LIMITS.messageMax })
  @Transform(trim)
  @IsString({ message: 'MESSAGE_REQUIRED' })
  @IsNotEmpty({ message: 'MESSAGE_REQUIRED' })
  @MaxLength(REQUEST_LIMITS.messageMax, { message: 'MESSAGE_TOO_LONG' })
  message: string = '';
}

export class RespondDto {
  @ApiPropertyOptional({ nullable: true, maxLength: REQUEST_LIMITS.responseMax, description: 'Messaggio di risposta facoltativo' })
  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(REQUEST_LIMITS.responseMax, { message: 'MESSAGE_TOO_LONG' })
  message?: string | null;
}

export class InviteDto {
  @ApiProperty({ format: 'uuid', description: 'Chi si invita' })
  @IsUUID('4', { message: 'USER_REQUIRED' })
  userId: string;

  @ApiPropertyOptional({ nullable: true, maxLength: REQUEST_LIMITS.messageMax })
  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(REQUEST_LIMITS.messageMax, { message: 'MESSAGE_TOO_LONG' })
  message?: string | null;
}

export class RequestListQueryDto {
  @ApiPropertyOptional({ enum: RequestStatus, description: 'Senza filtro: tutte. IN_ATTESA esclude le scadute.' })
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;
}

export class InvitableQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Persona da invitare: segna dove è già membro o già invitata' })
  @IsOptional()
  @IsUUID('4')
  userId?: string;
}

// ─── Uscita ───

export class RequestProjectDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ enum: ProjectStatus })
  status: ProjectStatus;

  @ApiProperty({ nullable: true, type: String })
  imageUrl: string | null;

  @ApiProperty({ description: 'false se eliminato o nascosto per chi guarda: niente link' })
  available: boolean;
}

export class RequestRoleDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;
}

export class ApplicantSkillDto {
  @ApiProperty({ format: 'uuid' })
  skillId: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ enum: SkillLevel, nullable: true, description: 'Livello del candidato; null se non ce l’ha' })
  level: SkillLevel | null;

  @ApiProperty({ enum: SkillLevel, nullable: true, description: 'Livello minimo richiesto dal ruolo' })
  minLevel: SkillLevel | null;

  @ApiProperty({ description: 'Ha almeno una prova visibile' })
  proven: boolean;
}

export class ApplicationDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: RequestStatus, description: 'Effettivo: IN_ATTESA oltre la scadenza = SCADUTA' })
  status: RequestStatus;

  @ApiProperty()
  message: string;

  @ApiProperty({ nullable: true, type: String })
  responseMessage: string | null;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  expiresAt: string;

  @ApiProperty({ nullable: true, type: String })
  respondedAt: string | null;

  @ApiProperty({ type: RequestProjectDto })
  project: RequestProjectDto;

  @ApiProperty({ type: RequestRoleDto })
  role: RequestRoleDto;

  @ApiProperty({ type: UserChipDto })
  applicant: UserChipDto;

  @ApiProperty({
    type: ApplicantSkillDto,
    isArray: true,
    description: 'Solo per il proprietario: le competenze richieste dal ruolo, col livello del candidato',
  })
  applicantSkills: ApplicantSkillDto[];
}

export class InvitationDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: RequestStatus })
  status: RequestStatus;

  @ApiProperty({ nullable: true, type: String })
  message: string | null;

  @ApiProperty({ nullable: true, type: String })
  responseMessage: string | null;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  expiresAt: string;

  @ApiProperty({ nullable: true, type: String })
  respondedAt: string | null;

  @ApiProperty({ type: RequestProjectDto })
  project: RequestProjectDto;

  @ApiProperty({ type: RequestRoleDto })
  role: RequestRoleDto;

  @ApiProperty({ type: UserChipDto })
  inviter: UserChipDto;

  @ApiProperty({ type: UserChipDto })
  invitee: UserChipDto;
}

export const INVITE_WARNINGS = ['NON_DISPONIBILE', 'ALREADY_INVITED_TO_PROJECT'] as const;
export type InviteWarning = (typeof INVITE_WARNINGS)[number];

export class InviteResultDto {
  @ApiProperty({ type: InvitationDto })
  invitation: InvitationDto;

  @ApiProperty({
    enum: INVITE_WARNINGS,
    isArray: true,
    description: 'Avvisi, non blocchi: persona non disponibile, già invitata su un altro ruolo dello stesso progetto',
  })
  warnings: InviteWarning[];
}

export class ProjectRequestsDto {
  @ApiProperty({ type: ApplicationDto, isArray: true, description: 'Candidature in attesa' })
  applications: ApplicationDto[];

  @ApiProperty({ type: InvitationDto, isArray: true, description: 'Inviti inviati in attesa' })
  invitations: InvitationDto[];
}

export class InvitableRoleDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  seatsFree: number;

  @ApiProperty({ description: 'La persona ha già un invito in attesa su questo ruolo' })
  alreadyInvited: boolean;
}

export class InvitableProjectDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ type: InvitableRoleDto, isArray: true, description: 'Ruoli APERTI con posti liberi' })
  roles: InvitableRoleDto[];

  @ApiProperty({ description: 'La persona fa già parte del team' })
  userIsMember: boolean;
}

export class RequestSummaryDto {
  @ApiProperty({ description: 'Mie candidature in attesa' })
  applicationsSent: number;

  @ApiProperty({ description: 'Miei inviti inviati in attesa' })
  invitationsSent: number;

  @ApiProperty({ description: 'Inviti ricevuti in attesa' })
  invitationsReceived: number;

  @ApiProperty({ description: 'Candidature in attesa sui miei progetti' })
  applicationsReceived: number;
}
