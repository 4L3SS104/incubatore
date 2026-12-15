import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { cleanName } from '../catalog-name.js';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? cleanName(value) : value);

export class ProposeSkillDto {
  @ApiProperty({ example: 'Svelte' })
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name: string;

  @ApiProperty({ format: 'uuid', description: 'Area in cui proporla' })
  @IsUUID()
  areaId: string;
}

export class ApproveSkillDto {
  @ApiPropertyOptional({ example: 'Svelte', description: "Nome corretto dall'admin (facoltativo)" })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ format: 'uuid', description: "Area scelta dall'admin (facoltativa)" })
  @IsOptional()
  @IsUUID()
  areaId?: string;
}

export class RejectSkillDto {
  @ApiPropertyOptional({ example: 'Esiste già come "Vue"', description: "Motivo, mostrato a chi l'ha proposta" })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class PendingCountDto {
  @ApiProperty({ example: 3 })
  count: number;
}
