import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SkillStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { cleanName } from '../catalog-name.js';
import { SkillAreaDto } from './skill.dto.js';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? cleanName(value) : value);
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

/** Percorso di studio o area, come li vede l'admin (anche disattivati). */
export class CatalogEntryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Web Developer' })
  name: string;

  @ApiProperty({ description: 'false = disattivato: non si può più scegliere, ma resta dove era già usato' })
  active: boolean;
}

export class CreateCatalogEntryDto {
  @ApiProperty({ example: 'Data Analyst' })
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;
}

export class UpdateCatalogEntryDto {
  @ApiPropertyOptional({ example: 'Data Analyst' })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ description: 'Disattiva (false) o riattiva (true). Non si cancella mai.' })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class ProposerDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Giulia' })
  firstName: string;

  @ApiProperty({ example: 'Rossi' })
  lastName: string;
}

/** Competenza come la vede l'admin: con stato, area e chi l'ha proposta. */
export class AdminSkillDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Vue' })
  name: string;

  @ApiProperty({ enum: SkillStatus })
  status: SkillStatus;

  @ApiProperty()
  active: boolean;

  @ApiProperty({ type: SkillAreaDto })
  area: SkillAreaDto;

  @ApiPropertyOptional({ type: ProposerDto, nullable: true })
  proposedBy: ProposerDto | null;

  @ApiProperty({ description: 'UTC ISO 8601' })
  createdAt: Date;

  @ApiPropertyOptional({ nullable: true, description: 'Quando è stata approvata o rifiutata (UTC ISO 8601)' })
  reviewedAt: Date | null;
}

export class AdminListSkillsQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  areaId?: string;

  @ApiPropertyOptional({ enum: SkillStatus })
  @IsOptional()
  @IsEnum(SkillStatus)
  status?: SkillStatus;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({ example: 'vu' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(80)
  q?: string;
}

export class CreateSkillDto {
  @ApiProperty({ example: 'Svelte' })
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  areaId: string;
}

export class UpdateSkillDto {
  @ApiPropertyOptional({ example: 'Svelte' })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  areaId?: string;

  @ApiPropertyOptional({ description: 'Disattiva (false) o riattiva (true). Non si cancella mai.' })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
