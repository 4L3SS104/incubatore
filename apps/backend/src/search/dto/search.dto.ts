import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Availability, ProjectStatus, SkillLevel } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { StudyPathRefDto } from '../../profile/dto/profile.dto.js';
import { ProjectRoleDto, UserChipDto } from '../../projects/dto/project-output.dto.js';
import type { PeopleFilters } from '../people-filters.js';
import type { ProjectFilters, RoleFilters } from '../project-filters.js';

export const MAX_PAGE_SIZE = 50;

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
/** `?skillIds=a&skillIds=b` e `?skillIds=a,b` danno la stessa lista; una sola competenza diventa `[a]`. */
const toList = ({ value }: { value: unknown }) =>
  (Array.isArray(value) ? value : [value])
    .flatMap((v) => (typeof v === 'string' ? v.split(',') : [v]))
    .map((v) => (typeof v === 'string' ? v.trim() : v))
    .filter((v) => v !== '');

/** Filtri comuni alle tre schede di Esplora: testo, competenze (tutte), pagina. Stanno nella query string. */
class SearchQueryDto {
  @ApiPropertyOptional({ description: 'Ogni parola deve comparire (vedi la descrizione della rotta)', maxLength: 100 })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    maxItems: 10,
    description: 'Competenze, tutte richieste. Ripetuto (`skillIds=a&skillIds=b`) o separato da virgole',
  })
  @IsOptional()
  @Transform(toList)
  @ArrayMaxSize(10)
  @IsUUID('4', { each: true })
  skillIds?: string[];

  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: MAX_PAGE_SIZE })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  pageSize?: number;
}

/** Filtri di Esplora › Persone (RF-13). */
export class PeopleSearchQueryDto extends SearchQueryDto implements PeopleFilters {
  @ApiPropertyOptional({ enum: SkillLevel, description: 'Livello minimo per ognuna delle competenze cercate' })
  @IsOptional()
  @IsEnum(SkillLevel)
  minLevel?: SkillLevel;

  @ApiPropertyOptional({ enum: Availability, description: 'Disponibilità effettiva ("fino al" scaduto = DA_AGGIORNARE)' })
  @IsOptional()
  @IsEnum(Availability)
  availability?: Availability;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  studyPathId?: string;

  @ApiPropertyOptional({ description: 'Solo docenti' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  onlyTeachers?: boolean;
}

/** Filtri di Esplora › Progetti (RF-14). */
export class ProjectsSearchQueryDto extends SearchQueryDto implements ProjectFilters {
  @ApiPropertyOptional({ format: 'uuid', description: "Almeno una competenza richiesta è di quest'area" })
  @IsOptional()
  @IsUUID('4')
  areaId?: string;

  @ApiPropertyOptional({ enum: ProjectStatus, description: 'Senza stato: solo progetti non conclusi né abbandonati' })
  @IsOptional()
  @IsEnum(ProjectStatus)
  status?: ProjectStatus;

  @ApiPropertyOptional({ description: 'Solo progetti con almeno un ruolo aperto' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  onlyOpenRoles?: boolean;
}

/** Filtri di Esplora › Ruoli aperti (RF-14). */
export class RolesSearchQueryDto extends SearchQueryDto implements RoleFilters {
  @ApiPropertyOptional({ format: 'uuid', description: "Almeno una competenza richiesta è di quest'area" })
  @IsOptional()
  @IsUUID('4')
  areaId?: string;

  @ApiPropertyOptional({
    enum: SkillLevel,
    description: 'Il mio livello: solo ruoli che chiedono al massimo questo livello (per le competenze scelte, o per tutte)',
  })
  @IsOptional()
  @IsEnum(SkillLevel)
  myLevel?: SkillLevel;

  @ApiPropertyOptional({ description: 'Solo ruoli adatti a me: le mie competenze soddisfano tutti i livelli minimi' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  fitsMe?: boolean;
}


export class PersonSkillDto {
  @ApiProperty({ format: 'uuid' })
  skillId: string;

  @ApiProperty({ example: 'Vue' })
  name: string;

  @ApiProperty({ enum: SkillLevel })
  level: SkillLevel;

  @ApiProperty({ description: 'Badge "dimostrata": almeno una prova visibile' })
  proven: boolean;
}

export class ProofThumbnailDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: '/api/proofs/…/image?v=…' })
  imageUrl: string;
}

/** Card di un risultato: niente email. */
export class PersonResultDto extends UserChipDto {
  @ApiProperty({ type: StudyPathRefDto, nullable: true })
  studyPath: StudyPathRefDto | null;

  @ApiProperty({ type: PersonSkillDto, isArray: true, description: 'Fino a 4: prima le cercate, poi le dimostrate' })
  skills: PersonSkillDto[];

  @ApiProperty({ type: ProofThumbnailDto, isArray: true, description: 'Fino a 3 miniature delle prove' })
  proofThumbnails: ProofThumbnailDto[];
}

export class PeoplePageDto {
  @ApiProperty({ type: PersonResultDto, isArray: true })
  items: PersonResultDto[];

  @ApiProperty({ description: 'Persone trovate in tutto' })
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;
}

// ─── RF-14 · Risultati ───

export class ProjectThumbDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'App aule studio' })
  title: string;

  @ApiProperty({ nullable: true, type: String, example: '/api/projects/…/image?v=…' })
  imageUrl: string | null;

  @ApiProperty({ enum: ProjectStatus })
  status: ProjectStatus;

  @ApiProperty({ description: 'Nascosto dalla moderazione: lo vedono solo admin e proprietario' })
  hidden: boolean;

  @ApiProperty({ example: 2, description: 'Ruoli APERTI con posti liberi (0 se concluso)' })
  openRoles: number;
}

export class ProjectsPageDto {
  @ApiProperty({ type: ProjectThumbDto, isArray: true })
  items: ProjectThumbDto[];

  @ApiProperty()
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;
}

export class ProjectRefDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'App aule studio' })
  title: string;

  @ApiProperty({ nullable: true, type: String })
  imageUrl: string | null;
}

/** Ruolo come nel dettaglio progetto (RF-09), più il progetto e se ci si può candidare. */
export class RoleResultDto extends ProjectRoleDto {
  @ApiProperty({ type: ProjectRefDto })
  project: ProjectRefDto;

  @ApiProperty({ description: 'Bottone Candidati: non admin, non nel team, nessuna candidatura in attesa, posti liberi' })
  canApply: boolean;

  @ApiProperty({ description: 'Ha già una candidatura in attesa su questo ruolo' })
  applied: boolean;
}

export class RolesPageDto {
  @ApiProperty({ type: RoleResultDto, isArray: true })
  items: RoleResultDto[];

  @ApiProperty({ description: 'Ruoli trovati (con "adatti a me": solo quelli adatti)' })
  total: number;

  @ApiProperty()
  page: number;

  @ApiProperty()
  pageSize: number;
}
