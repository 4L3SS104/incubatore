import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ReportStatus, ReportTarget } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { RequiredReasonDto } from '../../common/reason.dto.js';

/** Motivi della lista nella finestra "Segnala" (i testi sono in `it.json`). */
export const REPORT_REASONS = ['SPAM', 'LINGUAGGIO_OFFENSIVO', 'CONTENUTO_INAPPROPRIATO', 'FALSO_O_INGANNEVOLE', 'ALTRO'] as const;

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateReportDto {
  @ApiProperty({ enum: ReportTarget })
  @IsEnum(ReportTarget, { message: 'TARGET_INVALID' })
  targetType: ReportTarget;

  @ApiProperty({ format: 'uuid', description: 'Id del progetto, della persona, della prova o del messaggio' })
  @IsUUID('4', { message: 'TARGET_INVALID' })
  targetId: string;

  @ApiProperty({ enum: REPORT_REASONS })
  @IsIn(REPORT_REASONS, { message: 'REASON_INVALID' })
  reason: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(500, { message: 'DETAILS_TOO_LONG' })
  details?: string;
}

export class ReportCreatedDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: ReportStatus })
  status: ReportStatus;
}

export class ReportsQueryDto {
  @ApiPropertyOptional({ enum: ReportStatus, default: 'APERTA' })
  @IsOptional()
  @IsEnum(ReportStatus)
  status?: ReportStatus;

  @ApiPropertyOptional({ enum: ReportTarget })
  @IsOptional()
  @IsEnum(ReportTarget)
  targetType?: ReportTarget;
}

/** Archivia: motivo facoltativo. */
export class OptionalReasonDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString()
  @MaxLength(500, { message: 'REASON_TOO_LONG' })
  reason?: string;
}

/** Contenuti che l'admin può nascondere anche senza segnalazione. I messaggi no: li vede solo se segnalati. */
export const DIRECT_TARGETS = ['PROGETTO', 'PROFILO', 'PROVA'] as const;
export type DirectTarget = (typeof DIRECT_TARGETS)[number];

/** Nascondi o ripristina un contenuto senza passare da una segnalazione. */
export class ModerateContentDto extends RequiredReasonDto {
  @ApiProperty({ enum: DIRECT_TARGETS, description: 'I messaggi della chat si nascondono solo da una segnalazione' })
  @IsIn(DIRECT_TARGETS, { message: 'TARGET_INVALID' })
  targetType: DirectTarget;

  @ApiProperty({ format: 'uuid', description: 'Id del progetto, della persona o della prova' })
  @IsUUID('4', { message: 'TARGET_INVALID' })
  targetId: string;
}

// ─── Coda e dettaglio (AD6) ───

export class QueueItemDto {
  @ApiProperty({ enum: ReportTarget })
  targetType: ReportTarget;

  @ApiProperty({ format: 'uuid' })
  targetId: string;

  @ApiProperty({ description: 'Titolo, nome o inizio del messaggio' })
  label: string;

  @ApiProperty({ description: 'Già nascosto dalla moderazione' })
  hidden: boolean;

  @ApiProperty({ description: 'Segnalazioni su questo contenuto (con lo stato filtrato)' })
  count: number;

  @ApiProperty({ format: 'uuid', description: 'La più recente: per aprire il dettaglio e fare le azioni' })
  latestReportId: string;

  @ApiProperty()
  latestReason: string;

  @ApiProperty({ example: '2026-12-15T09:00:00.000Z' })
  latestAt: string;
}

class ReportAuthorDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  name: string;

  @ApiProperty({ description: 'Stato dell’account (per "Sospendi autore")' })
  status: string;
}

class ReportEntryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  reason: string;

  @ApiProperty({ nullable: true, type: String })
  details: string | null;

  @ApiProperty({ enum: ReportStatus })
  status: ReportStatus;

  @ApiProperty()
  createdAt: string;

  @ApiProperty({ type: ReportAuthorDto, description: 'Chi ha segnalato (solo id e nome)' })
  reporter: { id: string; name: string };
}

class PreviewMessageDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  sender: string;

  @ApiProperty({ nullable: true, type: String, description: 'null = eliminato dall’autore' })
  body: string | null;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  hidden: boolean;

  @ApiProperty({ description: 'Il messaggio segnalato (gli altri sono i 5 precedenti)' })
  reported: boolean;

  @ApiProperty({ type: [String], description: 'Nomi degli allegati, solo del messaggio segnalato' })
  attachments: string[];
}

class ReportPreviewDto {
  @ApiProperty({ enum: ReportTarget })
  kind: ReportTarget;

  @ApiProperty()
  title: string;

  @ApiProperty({ nullable: true, type: String })
  text: string | null;

  @ApiProperty({ nullable: true, type: String })
  imageUrl: string | null;

  @ApiProperty({ type: PreviewMessageDto, isArray: true, description: 'Solo per un messaggio: lui e i 5 precedenti' })
  messages: PreviewMessageDto[];
}

export class ReportDetailDto {
  @ApiProperty({ enum: ReportTarget })
  targetType: ReportTarget;

  @ApiProperty({ format: 'uuid' })
  targetId: string;

  @ApiProperty()
  hidden: boolean;

  @ApiProperty({ type: ReportAuthorDto })
  author: ReportAuthorDto;

  @ApiProperty({ type: ReportPreviewDto })
  preview: ReportPreviewDto;

  @ApiProperty({ type: ReportEntryDto, isArray: true, description: 'Tutte le segnalazioni su questo contenuto' })
  reports: ReportEntryDto[];
}
