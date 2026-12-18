import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { SkillLevel, ProjectStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

/** Limiti condivisi con il form del frontend. */
export const PROJECT_LIMITS = {
  titleMax: 120,
  descriptionMax: 5000,
  rolesMax: 10,
  roleTitleMax: 80,
  roleDescriptionMax: 300,
  seatsMax: 20,
  skillsPerRoleMax: 10,
} as const;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Testo facoltativo: vuoto = nessun testo. */
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);

export class RoleSkillInputDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  skillId: string;

  @ApiPropertyOptional({ enum: SkillLevel, nullable: true, description: 'Livello minimo; vuoto = qualsiasi livello' })
  @IsOptional()
  @IsEnum(SkillLevel)
  minLevel?: SkillLevel | null;
}

export class CreateRoleDto {
  @ApiProperty({ example: 'Sviluppatore frontend', maxLength: PROJECT_LIMITS.roleTitleMax })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'ROLE_TITLE_REQUIRED' })
  @MaxLength(PROJECT_LIMITS.roleTitleMax)
  title: string;

  @ApiPropertyOptional({ example: 'Interfaccia in Vue con PrimeVue', nullable: true, maxLength: PROJECT_LIMITS.roleDescriptionMax })
  @IsOptional()
  @Transform(trimOrNull)
  @IsString()
  @MaxLength(PROJECT_LIMITS.roleDescriptionMax)
  description?: string | null;

  @ApiProperty({ example: 2, minimum: 1, maximum: PROJECT_LIMITS.seatsMax, description: 'Posti totali per questo ruolo' })
  @IsInt()
  @Min(1, { message: 'SEATS_INVALID' })
  @Max(PROJECT_LIMITS.seatsMax, { message: 'SEATS_INVALID' })
  seats: number;

  @ApiProperty({ type: RoleSkillInputDto, isArray: true, maxItems: PROJECT_LIMITS.skillsPerRoleMax })
  @IsArray()
  @ArrayMaxSize(PROJECT_LIMITS.skillsPerRoleMax)
  @ArrayUnique((s: RoleSkillInputDto) => s?.skillId, { message: 'DUPLICATE_SKILL' })
  @ValidateNested({ each: true })
  @Type(() => RoleSkillInputDto)
  skills: RoleSkillInputDto[];
}

/** Modifica di un ruolo: ogni campo è facoltativo. `skills`, se c'è, sostituisce l'elenco. */
export class UpdateRoleDto extends PartialType(CreateRoleDto) {}

export class CreateProjectDto {
  @ApiProperty({ example: 'App aule studio', maxLength: PROJECT_LIMITS.titleMax })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'TITLE_REQUIRED' })
  @MaxLength(PROJECT_LIMITS.titleMax)
  title: string;

  @ApiProperty({ example: 'Un’app per prenotare le aule studio.', maxLength: PROJECT_LIMITS.descriptionMax })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'DESCRIPTION_REQUIRED' })
  @MaxLength(PROJECT_LIMITS.descriptionMax)
  description: string;

  @ApiProperty({ type: CreateRoleDto, isArray: true, minItems: 1, maxItems: PROJECT_LIMITS.rolesMax, description: 'Almeno un ruolo per pubblicare' })
  @IsArray()
  @ArrayMinSize(1, { message: 'ROLES_REQUIRED' })
  @ArrayMaxSize(PROJECT_LIMITS.rolesMax, { message: 'TOO_MANY_ROLES' })
  @ValidateNested({ each: true })
  @Type(() => CreateRoleDto)
  roles: CreateRoleDto[];
}

export class UpdateProjectDto extends PartialType(PickType(CreateProjectDto, ['title', 'description'] as const)) {}

export class ChangeStatusDto {
  @ApiProperty({ enum: ProjectStatus, description: 'IDEA ↔ IN_CORSO → CONCLUSO o ABBANDONATO (definitivi)' })
  @IsEnum(ProjectStatus)
  status: ProjectStatus;
}

export class FeedQueryDto {
  @ApiPropertyOptional({ description: 'Valore di `nextCursor` della pagina prima' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @ApiPropertyOptional({ default: 10, minimum: 1, maximum: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(30)
  limit?: number;
}
