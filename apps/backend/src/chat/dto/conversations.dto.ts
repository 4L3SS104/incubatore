import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, MinLength } from 'class-validator';
import { UserChipDto } from '../../projects/dto/project-output.dto.js';

export const MESSAGE_MAX_LENGTH = 2000;

export class OpenConversationDto {
  @ApiProperty({ format: 'uuid', description: 'La persona a cui scrivere' })
  @IsUUID('4')
  userId: string;
}

export class SendMessageDto {
  @ApiProperty({ minLength: 1, maxLength: MESSAGE_MAX_LENGTH, example: 'Ciao! Ho visto il tuo progetto.' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(MESSAGE_MAX_LENGTH)
  body: string;
}

export class MessagesQueryDto {
  @ApiPropertyOptional({ description: 'Valore di `nextCursor` della pagina prima: carica i messaggi più vecchi' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

/** Messaggio di testo. Eliminato o nascosto dalla moderazione: `body` è null. Date in UTC ISO 8601. */
export class MessageDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  conversationId: string;

  @ApiProperty({ format: 'uuid' })
  senderId: string;

  @ApiProperty({ nullable: true, type: String, example: 'Ciao!' })
  body: string | null;

  @ApiProperty({ enum: ['VISIBILE', 'ELIMINATO', 'NASCOSTO'] })
  status: 'VISIBILE' | 'ELIMINATO' | 'NASCOSTO';

  @ApiProperty({ example: '2026-12-16T10:00:00.000Z' })
  createdAt: string;
}

export class MessagesPageDto {
  @ApiProperty({ type: MessageDto, isArray: true, description: 'Dal più vecchio al più nuovo' })
  items: MessageDto[];

  @ApiProperty({ nullable: true, type: String, description: 'Da passare come `cursor` per i messaggi più vecchi; null se non ce ne sono' })
  nextCursor: string | null;
}

export class ConversationDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ type: UserChipDto, description: "L'altra persona della chat" })
  other: UserChipDto;

  @ApiProperty({ description: "false se l'altra persona è sospesa: non le si può più scrivere" })
  canWrite: boolean;

  @ApiProperty({ example: 2, description: "Messaggi dell'altra persona non ancora letti" })
  unreadCount: number;

  @ApiProperty({ type: MessageDto, nullable: true })
  lastMessage: MessageDto | null;

  @ApiProperty({ nullable: true, type: String, example: '2026-12-16T10:00:00.000Z' })
  lastMessageAt: string | null;
}

export class ChatUnreadCountDto {
  @ApiProperty({ example: 1, description: 'Quante chat hanno messaggi non letti' })
  unreadCount: number;
}
