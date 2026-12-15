import { describe, expect, it } from 'vitest';
import { catalogErrorKey } from './catalog-errors';
import { ApiError } from './client';

const apiError = (status: number, code?: string) => {
  const err = new ApiError(status, JSON.stringify(code ? { code } : {}) as never);
  // Il costruttore cambia con RF-04: il codice si imposta comunque qui, per il test.
  Object.defineProperty(err, 'code', { value: code ?? null });
  return err;
};

describe('catalogErrorKey', () => {
  it('traduce i codici noti del backend', () => {
    expect(catalogErrorKey(apiError(409, 'NAME_ALREADY_EXISTS'))).toBe('catalog.errors.NAME_ALREADY_EXISTS');
    expect(catalogErrorKey(apiError(409, 'SKILL_ALREADY_PROPOSED'))).toBe('catalog.errors.SKILL_ALREADY_PROPOSED');
  });

  it('403 senza codice: permesso negato', () => {
    expect(catalogErrorKey(apiError(403))).toBe('catalog.errors.forbidden');
  });

  it('codici sconosciuti ed errori di rete: messaggio generico', () => {
    expect(catalogErrorKey(apiError(500, 'BOH'))).toBe('catalog.errors.generic');
    expect(catalogErrorKey(new TypeError('Failed to fetch'))).toBe('catalog.errors.generic');
  });
});
