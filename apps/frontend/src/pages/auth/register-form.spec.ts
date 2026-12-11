import { describe, expect, it } from 'vitest';
import { type RegisterForm, validateRegister } from './register-form';

const valid: RegisterForm = {
  firstName: 'Giulia',
  lastName: 'Rossi',
  email: 'giulia.rossi@studenti.itsincom.it',
  password: 'Prova123!',
  confirmPassword: 'Prova123!',
  studyPathId: null,
};

describe('validateRegister', () => {
  it('accetta un form completo (il percorso è facoltativo)', () => {
    expect(validateRegister(valid)).toEqual({});
  });

  it('segnala i campi obbligatori vuoti o fatti solo di spazi', () => {
    const errors = validateRegister({ ...valid, firstName: '  ', lastName: '', email: '' });
    expect(errors).toEqual({
      firstName: 'auth.validation.required',
      lastName: 'auth.validation.required',
      email: 'auth.validation.required',
    });
  });

  it("rifiuta un'email senza dominio", () => {
    expect(validateRegister({ ...valid, email: 'giulia.rossi' }).email).toBe('auth.validation.email');
  });

  it('chiede almeno 8 caratteri, una lettera e un numero', () => {
    for (const password of ['Pr1!', 'solamentelettere', '1234567890']) {
      expect(validateRegister({ ...valid, password, confirmPassword: password }).password).toBe(
        'auth.validation.passwordRule',
      );
    }
  });

  it('controlla che le due password coincidano', () => {
    expect(validateRegister({ ...valid, confirmPassword: 'Prova123?' }).confirmPassword).toBe(
      'auth.validation.passwordMismatch',
    );
  });
});
