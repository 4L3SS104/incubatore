import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Availability, SkillLevel } from '@prisma/client';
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
import { UserChipDto } from '../../projects/dto/project-output.dto.js';
import type { PeopleFilters } from '../people-filters.js';

export const MAX_PAGE_SIZE = 50;

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
/** `?skillIds=a&skillIds=b` e `?skillIds=a,b` danno la stessa lista; una sola competenza diventa `[a]`. */
const toList = ({ value }: { value: unknown }) =>
  (Array.isArray(value) ? value : [value])
    .flatMap((v) => (typeof v === 'string' ? v.split(',') : [v]))
    .map((v) => (typeof v === 'string' ? v.trim() : v))
    .filter((v) => v !== '');

/** Filtri di Esplora › Persone (RF-13): stanno tutti nella query string. */
export class PeopleSearchQueryDto implements PeopleFilters {
  @ApiPropertyOptional({ description: 'Parole in nome, cognome o nome di una competenza', maxLength: 100 })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    maxItems: 10,
    description: 'Competenze: la persona le deve avere tutte. Ripetuto (`skillIds=a&skillIds=b`) o separato da virgole',
  })
  @IsOptional()
  @Transform(toList)
  @ArrayMaxSize(10)
  @IsUUID('4', { each: true })
  skillIds?: string[];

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
