import { HttpException, HttpStatus } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';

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
}

export function apiError(status: HttpStatus, code: string, message: string): HttpException {
  return new HttpException({ statusCode: status, code, message } satisfies ApiErrorDto, status);
}
