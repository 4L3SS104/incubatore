import { describe, expect, it } from 'vitest';
import { type RegisterForm, validateRegister } from './register-form';

const valid: RegisterForm = {
  firstName: 'Giulia',
  lastName: 'Rossi',
  email: 'giulia.rossi@studenti.itsincom.it',
  password: 'Prova123!',
  confirmPassword: 'Prova123!',
  studyPathId: null,
  acceptPrivacy: true,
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

  it("non si procede senza accettare l'informativa (RN-05)", () => {
    expect(validateRegister({ ...valid, acceptPrivacy: false })).toEqual({ acceptPrivacy: 'auth.validation.privacy' });
  });

  it("rifiuta un'email senza dominio", () => {
    expect(validateRegister({ ...valid, email: 'giulia.rossi' }).email).toBe('auth.validation.email');
  });

  it('chiede almeno 8 caratteri, una maiuscola, un numero e un carattere speciale', () => {
    for (const password of ['Pr1!', 'Solamentelettere!', '1234567890!', 'Prova1234', 'Prova 1234', 'prova1234!']) {
      expect(validateRegister({ ...valid, password, confirmPassword: password }).password).toBe(
        'auth.validation.passwordRule',
      );
    }
  });

  it('accetta lettere accentate (anche maiuscole) e qualunque simbolo come carattere speciale', () => {
    for (const password of ['Prova123!', 'Perché2026_', 'Èlite2026€', 'Nido.2026', 'casa#Mia9']) {
      expect(validateRegister({ ...valid, password, confirmPassword: password }).password).toBeUndefined();
    }
  });

  it('controlla che le due password coincidano', () => {
    expect(validateRegister({ ...valid, confirmPassword: 'Prova123?' }).confirmPassword).toBe(
      'auth.validation.passwordMismatch',
    );
  });
});
