import { api } from './client';

export type AccountStatus = 'IN_ATTESA' | 'ATTIVO' | 'RIFIUTATO' | 'SOSPESO';

export interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  studyPathId?: string;
}

export interface VerifyEmailResult {
  emailVerifiedAt: string;
  status: AccountStatus;
}

export const register = (input: RegisterInput) =>
  api<{ email: string; status: 'IN_ATTESA' }>('/auth/register', { method: 'POST', body: JSON.stringify(input) });

export const verifyEmail = (token: string) =>
  api<VerifyEmailResult>('/auth/verify-email', { method: 'POST', body: JSON.stringify({ token }) });

export const resendVerification = (email: string) =>
  api<void>('/auth/resend-verification', { method: 'POST', body: JSON.stringify({ email }) });
