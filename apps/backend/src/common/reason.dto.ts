import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

/**
 * Motivazione obbligatoria (CLAUDE.md): rimuovere un membro, uscire, passare la proprietà,
 * eliminare un progetto, sospendere un account. Spazi iniziali e finali tolti: "   " non vale.
 */
export class RequiredReasonDto {
  @ApiProperty({ example: 'Il progetto non va più avanti', maxLength: 500 })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'REASON_REQUIRED' })
  @IsNotEmpty({ message: 'REASON_REQUIRED' })
  @MaxLength(500, { message: 'REASON_TOO_LONG' })
  // Motivo mancante = stringa vuota: così l'unico errore è REASON_REQUIRED (non anche REASON_TOO_LONG).
  reason: string = '';
}
