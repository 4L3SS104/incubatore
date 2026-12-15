import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class SkillAreaDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Frontend' })
  name: string;
}

export class SkillDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Vue' })
  name: string;

  @ApiProperty({ type: SkillAreaDto })
  area: SkillAreaDto;
}

export class ListSkillsQueryDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Solo le competenze di questa area' })
  @IsOptional()
  @IsUUID()
  areaId?: string;

  @ApiPropertyOptional({ example: 'vu', description: 'Testo contenuto nel nome (maiuscole indifferenti)' })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(80)
  q?: string;
}
