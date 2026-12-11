import { createHash, randomBytes } from 'node:crypto';

/** Token monouso (verifica email, reset password): nel DB va solo l'hash SHA-256. */
export function createOneTimeToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, hash: hashToken(token) };
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}
