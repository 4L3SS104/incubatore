import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { apiError } from '../common/api-error.js';
import { loadConfig } from '../config/env.js';

/**
 * URL firmati per avatar, copertine e immagini delle prove.
 *
 * Il tag `<img>` non manda il token di accesso, quindi le rotte delle immagini non possono chiedere il login.
 * L'URL però lo crea solo il backend, dentro le risposte di chi ha fatto l'accesso: contiene una scadenza e una
 * firma HMAC. Chi conosce solo l'ID della persona o del progetto non può costruirlo.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

/** Il segreto dei JWT serve da base: l'etichetta separa i due usi, una firma non vale mai come token. */
const signature = (path: string, version: string, expires: string) =>
  createHmac('sha256', loadConfig().jwtAccessSecret)
    .update(`nido-image|${path}|${version}|${expires}`)
    .digest('base64url');

/** Nome del file su disco (un UUID) senza estensione: cambia a ogni upload. */
export const fileVersion = (path: string) => path.split('/').pop()?.split('.')[0] ?? '';

/**
 * URL di un'immagine, valido da 1 a 2 giorni. La scadenza è a fine giornata (UTC): per tutto il giorno l'URL
 * resta uguale, così il browser usa la copia in cache. `v` cambia a ogni nuova immagine.
 */
export function signedImageUrl(path: string, filePath: string, now = Date.now()): string {
  const version = fileVersion(filePath);
  const expires = String((Math.floor(now / DAY_MS) + 2) * DAY_MS);
  return `${path}?v=${version}&exp=${expires}&sig=${signature(path, version, expires)}`;
}

export function isValidImageUrl(path: string, query: Record<string, unknown>, now = Date.now()): boolean {
  const { v, exp, sig } = query;
  if (typeof v !== 'string' || typeof exp !== 'string' || typeof sig !== 'string') return false;
  if (!/^\d+$/.test(exp) || Number(exp) <= now) return false;
  const given = Buffer.from(sig);
  const expected = Buffer.from(signature(path, v, exp));
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Da mettere sulle rotte `@Public()` delle immagini. */
@Injectable()
export class SignedImageGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (isValidImageUrl(req.originalUrl.split('?')[0]!, req.query)) return true;
    throw apiError(HttpStatus.FORBIDDEN, 'IMAGE_LINK_INVALID', "Il link dell'immagine non è valido o è scaduto");
  }
}
