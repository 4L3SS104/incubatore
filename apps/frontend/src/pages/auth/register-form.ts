/** Controlli del form di registrazione, uguali a quelli del backend (RegisterDto). */
export interface RegisterForm {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  confirmPassword: string;
  studyPathId: string | null;
  acceptPrivacy: boolean;
}

export type RegisterField = keyof RegisterForm;
/** Chiavi di it.json (`auth.validation.*`). */
export type RegisterErrors = Partial<Record<RegisterField, string>>;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Stessa regola del backend (`backend/src/auth/password.rules.ts`):
 * 8–128 caratteri, almeno una maiuscola, un numero e un carattere speciale.
 */
export function isValidPassword(password: string): boolean {
  return (
    password.length >= 8 &&
    password.length <= 128 &&
    /\p{Lu}/u.test(password) &&
    /\p{N}/u.test(password) &&
    // Speciale = né lettera, né numero, né spazio (es. ! ? # @ . _ -).
    /[^\p{L}\p{N}\s]/u.test(password)
  );
}

export function validateRegister(form: RegisterForm): RegisterErrors {
  const errors: RegisterErrors = {};
  if (!form.firstName.trim()) errors.firstName = 'auth.validation.required';
  if (!form.lastName.trim()) errors.lastName = 'auth.validation.required';
  if (!form.email.trim()) errors.email = 'auth.validation.required';
  else if (!EMAIL.test(form.email.trim())) errors.email = 'auth.validation.email';
  if (!form.password) errors.password = 'auth.validation.required';
  else if (!isValidPassword(form.password)) errors.password = 'auth.validation.passwordRule';
  if (!form.confirmPassword) errors.confirmPassword = 'auth.validation.required';
  else if (form.confirmPassword !== form.password) errors.confirmPassword = 'auth.validation.passwordMismatch';
  if (!form.acceptPrivacy) errors.acceptPrivacy = 'auth.validation.privacy';
  return errors;
}

export function isValidEmail(email: string): boolean {
  return EMAIL.test(email.trim());
}
