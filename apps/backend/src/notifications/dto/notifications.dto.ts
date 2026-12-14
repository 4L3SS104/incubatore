import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { NotificationType } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class NotificationsQueryDto {
  @ApiPropertyOptional({ description: 'Valore di `nextCursor` della pagina prima' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;

  @ApiPropertyOptional({ description: 'Solo quelle non lette', default: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  unread?: boolean;
}

/** Notifica: solo tipo e dati, il testo lo compone il frontend con vue-i18n. Date in UTC ISO 8601. */
export class NotificationDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: NotificationType })
  type: NotificationType;

  @ApiProperty({
    type: Object,
    description: 'Id e nomi utili a comporre il testo e il link (es. projectId, projectTitle, roleTitle, actorName, reason)',
  })
  payload: Record<string, unknown>;

  @ApiProperty({ nullable: true, type: String, example: null })
  readAt: string | null;

  @ApiProperty({ example: '2026-12-14T10:00:00.000Z' })
  createdAt: string;
}

export class NotificationsPageDto {
  @ApiProperty({ type: NotificationDto, isArray: true })
  items: NotificationDto[];

  @ApiProperty({ nullable: true, type: String, description: 'Da passare come `cursor` per la pagina dopo; null se è finita' })
  nextCursor: string | null;

  @ApiProperty({ example: 3 })
  unreadCount: number;
}

export class UnreadCountDto {
  @ApiProperty({ example: 3 })
  unreadCount: number;
}

export class ReadAllResultDto {
  @ApiProperty({ example: 3, description: 'Quante notifiche sono state segnate come lette' })
  updated: number;
}
