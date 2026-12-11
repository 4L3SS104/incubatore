import { HttpException, HttpStatus } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Corpo delle risposte di errore "di dominio": oltre al messaggio c'è un `code`
 * stabile, che il frontend traduce con i testi di it.json.
 */
export class ApiErrorDto {
  @ApiProperty({ example: 400 })
  statusCode: number;

  @ApiProperty({ example: 'EMAIL_DOMAIN_NOT_ALLOWED' })
  code: string;

  @ApiProperty({ example: "Il dominio dell'email non è ammesso" })
  message: string;

  @ApiPropertyOptional({
    example: 'Account usato per spam',
    description: "Motivo scritto dall'admin (es. account rifiutato o sospeso), da mostrare all'utente",
  })
  reason?: string;
}

export function apiError(status: HttpStatus, code: string, message: string, reason?: string | null): HttpException {
  const body: ApiErrorDto = { statusCode: status, code, message };
  if (reason) body.reason = reason;
  return new HttpException(body, status);
}
