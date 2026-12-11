import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore } from '@/stores/auth';
import { api, ApiError } from './client';

/** Risposta finta di fetch: JSON se `body` è un oggetto, testo se è una stringa. */
function reply(status: number, body?: unknown) {
  const text = body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  return new Response(status === 204 ? null : text, { status });
}

/** Esegue la funzione e restituisce l'ApiError lanciato. */
async function catchApiError(fn: () => Promise<unknown>) {
  try {
    await fn();
  } catch (err) {
    if (err instanceof ApiError) return err;
    throw err;
  }
  throw new Error('Mi aspettavo un ApiError');
}

describe('api() · client HTTP verso il backend', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    setActivePinia(createPinia());
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  /** Header Authorization della chiamata n. `i` a fetch. */
  const authHeaderOf = (i: number) => new Headers(fetchMock.mock.calls[i][1].headers).get('Authorization');

  it('chiama /api + path, manda il Bearer e i cookie, e restituisce il JSON', async () => {
    useAuthStore().accessToken = 'token-1';
    fetchMock.mockResolvedValueOnce(reply(200, { ok: true }));

    await expect(api('/auth/me')).resolves.toEqual({ ok: true });

    expect(fetchMock.mock.calls[0][0]).toBe('/api/auth/me');
    expect(fetchMock.mock.calls[0][1].credentials).toBe('include');
    expect(authHeaderOf(0)).toBe('Bearer token-1');
  });

  it('senza token non manda Authorization', async () => {
    fetchMock.mockResolvedValueOnce(reply(200, {}));
    await api('/health');
    expect(authHeaderOf(0)).toBeNull();
  });

  it('risposta 204: restituisce undefined', async () => {
    fetchMock.mockResolvedValueOnce(reply(204));
    await expect(api('/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
  });

  it('401 su una rotta normale: fa il refresh una volta e ripete la richiesta con il token nuovo', async () => {
    const auth = useAuthStore();
    auth.accessToken = 'scaduto';
    const refresh = vi.spyOn(auth, 'refresh').mockImplementation(async () => {
      auth.accessToken = 'nuovo';
      return true;
    });
    fetchMock.mockResolvedValueOnce(reply(401, { code: 'NON_AUTENTICATO' })).mockResolvedValueOnce(reply(200, { id: 'u-1' }));

    await expect(api('/auth/me')).resolves.toEqual({ id: 'u-1' });

    expect(refresh).toHaveBeenCalledTimes(1);
    expect(authHeaderOf(1)).toBe('Bearer nuovo');
  });

  it('401 e refresh fallito: ApiError 401, senza ripetere la richiesta', async () => {
    vi.spyOn(useAuthStore(), 'refresh').mockResolvedValue(false);
    fetchMock.mockResolvedValueOnce(reply(401, { code: 'NON_AUTENTICATO' }));

    const err = await catchApiError(() => api('/auth/me'));

    expect(err.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('401 ripetuto dopo un refresh riuscito: niente secondo refresh (nessun ciclo infinito)', async () => {
    const refresh = vi.spyOn(useAuthStore(), 'refresh').mockResolvedValue(true);
    fetchMock.mockResolvedValue(reply(401, { code: 'NON_AUTENTICATO' }));

    const err = await catchApiError(() => api('/auth/me'));

    expect(err.status).toBe(401);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('401 su /auth/login: sono credenziali sbagliate, non una sessione scaduta (niente refresh)', async () => {
    const refresh = vi.spyOn(useAuthStore(), 'refresh');
    fetchMock.mockResolvedValueOnce(reply(401, { code: 'CREDENZIALI_ERRATE' }));

    const err = await catchApiError(() => api('/auth/login', { method: 'POST', body: '{}' }));

    expect(err.code).toBe('CREDENZIALI_ERRATE');
    expect(refresh).not.toHaveBeenCalled();
  });

  it('errore del servizio { code, reason }: ApiError con codice e motivo', async () => {
    fetchMock.mockResolvedValueOnce(reply(403, { code: 'ACCOUNT_SOSPESO', reason: 'Spam' }));

    const err = await catchApiError(() => api('/auth/login', { method: 'POST', body: '{}' }));

    expect(err).toMatchObject({ status: 403, code: 'ACCOUNT_SOSPESO', codes: ['ACCOUNT_SOSPESO'], reason: 'Spam' });
  });

  it('errore di validazione { message: [...] }: ApiError con tutti i codici', async () => {
    fetchMock.mockResolvedValueOnce(
      reply(400, { message: ['PASSWORD_DEBOLE', 'PASSWORD_TROPPO_LUNGA'], error: 'Bad Request', statusCode: 400 }),
    );

    const err = await catchApiError(() => api('/auth/change-password', { method: 'POST', body: '{}' }));

    expect(err).toMatchObject({ status: 400, code: 'PASSWORD_DEBOLE', codes: ['PASSWORD_DEBOLE', 'PASSWORD_TROPPO_LUNGA'] });
  });

  it('risposta non JSON (es. 502 di nginx): codice ERRORE_SCONOSCIUTO', async () => {
    fetchMock.mockResolvedValueOnce(reply(502, '<html>Bad Gateway</html>'));
    const err = await catchApiError(() => api('/projects'));
    expect(err).toMatchObject({ status: 502, code: 'ERRORE_SCONOSCIUTO' });
  });

  it('rete assente (fetch fallisce): status 0 e codice RETE_NON_DISPONIBILE', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const err = await catchApiError(() => api('/projects'));
    expect(err).toMatchObject({ status: 0, code: 'RETE_NON_DISPONIBILE' });
  });
});
