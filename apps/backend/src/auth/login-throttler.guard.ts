import { HttpStatus, Injectable } from '@nestjs/common';
import { ThrottlerGuard, type ThrottlerOptions } from '@nestjs/throttler';
import { apiError } from '../common/api-error.js';

export const LOGIN_MAX_ATTEMPTS = 5;

/**
 * Al massimo 5 tentativi di login al minuto per ogni coppia IP + email.
 * Senza `name`: così l'header di risposta è lo standard `Retry-After` (con un nome sarebbe `Retry-After-<nome>`).
 */
export const loginThrottlerOptions: ThrottlerOptions = {
  ttl: 60_000, // finestra di 1 minuto, in millisecondi
  limit: LOGIN_MAX_ATTEMPTS,
};

/**
 * Limite ai tentativi di login (RF-04, ADR-005): rallenta chi prova a indovinare le password.
 * Si usa solo sulla rotta di login, con `@UseGuards(LoginThrottlerGuard)`.
 */
@Injectable()
export class LoginThrottlerGuard extends ThrottlerGuard {
  /**
   * Chiave del contatore: IP + email. Solo l'IP non basterebbe (a scuola molti escono dallo
   * stesso IP), sola l'email permetterebbe a chiunque di bloccare l'account di un altro.
   * La guard gira prima della validazione, quindi l'email va ripulita qui.
   */
  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const body = req.body as { email?: unknown } | undefined;
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    return `${String(req.ip)}|${email}`;
  }

  /** Stesso formato degli altri errori: un codice che il frontend traduce. */
  protected override async throwThrottlingException(): Promise<void> {
    throw apiError(HttpStatus.TOO_MANY_REQUESTS, 'TOO_MANY_ATTEMPTS', 'Troppi tentativi: riprova tra un minuto');
  }
}
