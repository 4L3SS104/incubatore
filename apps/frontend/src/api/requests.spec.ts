import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n';
import { ApiError } from './client';
import { daysLeft, requestErrorKey } from './requests';

describe('richieste (RF-10, RF-11)', () => {
  it('giorni alla scadenza, mai negativi', () => {
    const now = new Date('2026-12-14T10:00:00Z');
    expect(daysLeft('2026-12-28T10:00:00Z', now)).toBe(14);
    expect(daysLeft('2026-12-14T18:00:00Z', now)).toBe(1);
    expect(daysLeft('2026-12-01T00:00:00Z', now)).toBe(0);
  });

  it('testo della scadenza al plurale', () => {
    const t = i18n.global.t as unknown as (key: string, n: number) => string;
    expect(t('requests.expiresIn', 0)).toBe('Scade oggi');
    expect(t('requests.expiresIn', 1)).toBe('Scade domani');
    expect(t('requests.expiresIn', 14)).toBe('Scade tra 14 giorni');
  });

  it('errori noti con il loro testo, gli altri generici', () => {
    expect(requestErrorKey(new ApiError(409, { code: 'ALREADY_APPLIED' }))).toBe('requests.errors.ALREADY_APPLIED');
    expect(requestErrorKey(new ApiError(400, { message: ['MESSAGE_REQUIRED'] }))).toBe('requests.errors.MESSAGE_REQUIRED');
    expect(requestErrorKey(new ApiError(500, {}))).toBe('requests.errors.generic');
  });
});
