import { isValidEmail, isValidPassword } from './register-form';

/** Chiavi di it.json (`auth.validation.*`) per campo. */
export type FieldErrors<F extends string> = Partial<Record<F, string>>;

/** Accedi: basta che i campi ci siano; la password vera la controlla il backend. */
export function validateLogin(form: { email: string; password: string }): FieldErrors<'email' | 'password'> {
  const errors: FieldErrors<'email' | 'password'> = {};
  if (!form.email.trim()) errors.email = 'auth.validation.required';
  else if (!isValidEmail(form.email)) errors.email = 'auth.validation.email';
  if (!form.password) errors.password = 'auth.validation.required';
  return errors;
}

/** Password dimenticata: solo l'email. */
export function validateEmail(email: string): FieldErrors<'email'> {
  if (!email.trim()) return { email: 'auth.validation.required' };
  if (!isValidEmail(email)) return { email: 'auth.validation.email' };
  return {};
}

/** Nuova password + conferma (reimposta e cambia password): stesse regole della registrazione. */
export function validateNewPassword(form: {
  password: string;
  confirmPassword: string;
}): FieldErrors<'password' | 'confirmPassword'> {
  const errors: FieldErrors<'password' | 'confirmPassword'> = {};
  if (!form.password) errors.password = 'auth.validation.required';
  else if (!isValidPassword(form.password)) errors.password = 'auth.validation.passwordRule';
  if (!form.confirmPassword) errors.confirmPassword = 'auth.validation.required';
  else if (form.confirmPassword !== form.password) errors.confirmPassword = 'auth.validation.passwordMismatch';
  return errors;
}
