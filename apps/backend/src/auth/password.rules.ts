import { applyDecorators } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export const PASSWORD_MIN_LENGTH = 8;
/** Limite alto: argon2 su una stringa enorme costa tempo, e qualcuno potrebbe usarlo per rallentare il server. */
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Regole di una password nuova, uguali in tutta l'app (registrazione RF-01, cambio e reset RF-04)
 * e uguali al controllo del form nel browser (`frontend/src/pages/auth/register-form.ts`):
 * 8–128 caratteri, almeno una maiuscola, un numero e un carattere speciale.
 * Regex Unicode (`\p{…}`): valgono anche le lettere accentate (È è una maiuscola).
 * I messaggi sono codici: il frontend li traduce con `it.json`.
 */
export function PasswordRules() {
  const weak = { message: 'PASSWORD_TOO_WEAK' };
  return applyDecorators(
    ApiProperty({
      example: 'Prova123!',
      minLength: PASSWORD_MIN_LENGTH,
      maxLength: PASSWORD_MAX_LENGTH,
      description: 'Almeno 8 caratteri, con una maiuscola, un numero e un carattere speciale (es. ! ? # @)',
    }),
    IsString(),
    MinLength(PASSWORD_MIN_LENGTH, weak),
    MaxLength(PASSWORD_MAX_LENGTH, { message: 'PASSWORD_TOO_LONG' }),
    Matches(/\p{Lu}/u, weak), // una maiuscola
    Matches(/\p{N}/u, weak), // un numero
    Matches(/[^\p{L}\p{N}\s]/u, weak), // un carattere speciale: né lettera, né numero, né spazio
  );
}
