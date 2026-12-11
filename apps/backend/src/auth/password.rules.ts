import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsStrongPassword, MaxLength } from 'class-validator';

export const PASSWORD_MIN_LENGTH = 8;
/** Limite alto: argon2 su una stringa enorme costa tempo, e qualcuno potrebbe usarlo per rallentare il server. */
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Regole di una password nuova, uguali in tutta l'app (cambio password, reset, registrazione RF-01):
 * almeno 8 caratteri, una maiuscola, un numero e un simbolo.
 * I messaggi sono codici: il frontend li traduce con `it.json`.
 */
export function PasswordRules() {
  return applyDecorators(
    ApiProperty({
      example: 'Demo123!',
      minLength: PASSWORD_MIN_LENGTH,
      maxLength: PASSWORD_MAX_LENGTH,
      description: 'Almeno 8 caratteri, con una maiuscola, un numero e un simbolo',
    }),
    IsString(),
    IsStrongPassword(
      { minLength: PASSWORD_MIN_LENGTH, minLowercase: 0, minUppercase: 1, minNumbers: 1, minSymbols: 1 },
      { message: 'PASSWORD_DEBOLE' },
    ),
    MaxLength(PASSWORD_MAX_LENGTH, { message: 'PASSWORD_TROPPO_LUNGA' }),
  );
}
