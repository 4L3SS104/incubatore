import { describe, expect, it } from 'vitest';
import { validateEmail, validateLogin, validateNewPassword } from './password-forms';

describe('validateLogin', () => {
  it('campi vuoti: obbligatori', () => {
    expect(validateLogin({ email: ' ', password: '' })).toEqual({
      email: 'auth.validation.required',
      password: 'auth.validation.required',
    });
  });

  it('email non valida', () => {
    expect(validateLogin({ email: 'mario', password: 'x' })).toEqual({ email: 'auth.validation.email' });
  });

  it('non controlla le regole della password (vecchie password restano valide)', () => {
    expect(validateLogin({ email: 'mario@its.it', password: 'x' })).toEqual({});
  });
});

describe('validateEmail', () => {
  it('vuota, non valida, valida', () => {
    expect(validateEmail('')).toEqual({ email: 'auth.validation.required' });
    expect(validateEmail('mario@')).toEqual({ email: 'auth.validation.email' });
    expect(validateEmail(' mario@its.it ')).toEqual({});
  });
});

describe('validateNewPassword', () => {
  it('password debole', () => {
    expect(validateNewPassword({ password: 'prova123!', confirmPassword: 'prova123!' })).toEqual({
      password: 'auth.validation.passwordRule',
    });
  });

  it('conferma diversa', () => {
    expect(validateNewPassword({ password: 'Prova123!', confirmPassword: 'Prova123?' })).toEqual({
      confirmPassword: 'auth.validation.passwordMismatch',
    });
  });

  it('password valida e confermata', () => {
    expect(validateNewPassword({ password: 'Èlite2026_', confirmPassword: 'Èlite2026_' })).toEqual({});
  });
});
