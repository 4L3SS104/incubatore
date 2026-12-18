import { api } from './client';

export type AccountStatus = 'IN_ATTESA' | 'ATTIVO' | 'RIFIUTATO' | 'SOSPESO';

export interface RegisterInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  studyPathId?: string;
  acceptPrivacy: boolean;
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

// ─── RF-04 · Password ───

export const forgotPassword = (email: string) =>
  api<void>('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email }) });

export const resetPassword = (token: string, password: string, acceptPrivacy?: boolean) =>
  api<void>('/auth/reset-password', { method: 'POST', body: JSON.stringify({ token, password, acceptPrivacy }) });

/** Risponde con un access token nuovo: le altre sessioni sono chiuse, questa resta aperta. */
export const changePassword = (currentPassword: string, newPassword: string) =>
  api<{ accessToken: string }>('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
