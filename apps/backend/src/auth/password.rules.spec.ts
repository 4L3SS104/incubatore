import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { PASSWORD_MAX_LENGTH, PasswordRules } from './password.rules.js';

/** Classe usata solo nel test: un DTO con un solo campo che segue le regole della password. */
class ProvaDto {
  @PasswordRules()
  password: string;
}

/** Restituisce gli errori di validazione del campo `password` (vuoto = password accettata). */
async function errorsFor(password: unknown) {
  const errors = await validate(plainToInstance(ProvaDto, { password }));
  return errors.flatMap((e) => Object.values(e.constraints ?? {}));
}

describe('PasswordRules: almeno 8 caratteri, una maiuscola, un numero e un simbolo', () => {
  it('accetta le password demo del seed', async () => {
    expect(await errorsFor('Demo123!')).toEqual([]);
    expect(await errorsFor('Admin123!')).toEqual([]);
  });

  it('rifiuta una password più corta di 8 caratteri', async () => {
    expect(await errorsFor('Ab1!xyz')).toContain('PASSWORD_TOO_WEAK');
  });

  it('rifiuta una password senza maiuscola', async () => {
    expect(await errorsFor('demo1234!')).toContain('PASSWORD_TOO_WEAK');
  });

  it('rifiuta una password senza numero', async () => {
    expect(await errorsFor('DemoDemo!')).toContain('PASSWORD_TOO_WEAK');
  });

  it('rifiuta una password senza simbolo', async () => {
    expect(await errorsFor('Demo12345')).toContain('PASSWORD_TOO_WEAK');
  });

  it('lo spazio non conta come simbolo', async () => {
    expect(await errorsFor('Demo 12345')).toContain('PASSWORD_TOO_WEAK');
  });

  it('accetta maiuscole accentate e qualsiasi simbolo (stessa regola del form nel browser)', async () => {
    expect(await errorsFor('Èlite2026_')).toEqual([]);
    expect(await errorsFor('Perché2026€')).toEqual([]);
  });

  it(`rifiuta una password più lunga di ${PASSWORD_MAX_LENGTH} caratteri`, async () => {
    const tooLong = 'Aa1!' + 'x'.repeat(PASSWORD_MAX_LENGTH);
    expect(await errorsFor(tooLong)).toContain('PASSWORD_TOO_LONG');
  });

  it('rifiuta un valore che non è una stringa', async () => {
    expect(await errorsFor(12345678)).not.toEqual([]);
  });
});
