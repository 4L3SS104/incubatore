import { createPinia, setActivePinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthStore, type CurrentUser } from './auth';

const me: CurrentUser = {
  id: '1',
  email: 'giulia.bianchi@studenti.itsincom.it',
  firstName: 'Giulia',
  lastName: 'Bianchi',
  role: 'STUDENTE',
  status: 'ATTIVO',
  onboardingDoneAt: null,
  avatarUrl: null,
};

const json = (status: number, body?: unknown) =>
  new Response(status === 204 || body === undefined ? null : JSON.stringify(body), { status });

/** Percorsi chiamati, in ordine (senza il prefisso /api). */
const calledPaths = (fetchMock: ReturnType<typeof vi.fn>) =>
  fetchMock.mock.calls.map(([url]) => String(url).replace('/api', ''));

describe('store auth (RF-04)', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    setActivePinia(createPinia());
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it("login: salva l'access token e carica l'utente da /auth/me", async () => {
    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'a1' })).mockResolvedValueOnce(json(200, me));
    const auth = useAuthStore();

    await expect(auth.login('giulia.bianchi@studenti.itsincom.it', 'Prova123!')).resolves.toEqual(me);

    expect(calledPaths(fetchMock)).toEqual(['/auth/login', '/auth/me']);
    expect(new Headers(fetchMock.mock.calls[1][1].headers).get('Authorization')).toBe('Bearer a1');
    expect(auth.user).toEqual(me);
    expect(auth.isLoggedIn).toBe(true);
  });

  it("login sbagliato: l'errore arriva alla pagina e nessuno risulta loggato", async () => {
    fetchMock.mockResolvedValueOnce(json(401, { statusCode: 401, code: 'INVALID_CREDENTIALS', message: '…' }));
    const auth = useAuthStore();

    await expect(auth.login('x@y.it', 'sbagliata')).rejects.toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(auth.isLoggedIn).toBe(false);
    expect(calledPaths(fetchMock)).toEqual(['/auth/login']); // niente refresh dopo un login sbagliato
  });

  it('restore: ricaricando la pagina si resta loggati grazie al cookie', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'a2' })).mockResolvedValueOnce(json(200, me));
    const auth = useAuthStore();

    await auth.restore();

    expect(calledPaths(fetchMock)).toEqual(['/auth/refresh', '/auth/me']);
    expect(auth.user).toEqual(me);
    expect(auth.ready).toBe(true);
  });

  it("restore senza cookie valido: ospite, ma l'app è pronta", async () => {
    fetchMock.mockResolvedValueOnce(json(401, { statusCode: 401, code: 'REFRESH_TOKEN_INVALID', message: '…' }));
    const auth = useAuthStore();

    await auth.restore();

    expect(auth.user).toBeNull();
    expect(auth.ready).toBe(true);
  });

  it('due refresh insieme: una sola richiesta al server (il token ruota a ogni uso)', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'a3' })).mockResolvedValueOnce(json(200, me));
    const auth = useAuthStore();

    const [first, second] = await Promise.all([auth.refresh(), auth.refresh()]);

    expect([first, second]).toEqual([true, true]);
    expect(calledPaths(fetchMock).filter((p) => p === '/auth/refresh')).toHaveLength(1);
  });

  it('logout: chiama il server e chiude la sessione locale', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'a1' })).mockResolvedValueOnce(json(200, me));
    const auth = useAuthStore();
    await auth.login('giulia.bianchi@studenti.itsincom.it', 'Prova123!');

    fetchMock.mockResolvedValueOnce(json(204));
    await auth.logout();

    expect(calledPaths(fetchMock).at(-1)).toBe('/auth/logout');
    expect(auth.accessToken).toBeNull();
    expect(auth.user).toBeNull();
  });

  it('logout con il server spento: la sessione locale si chiude lo stesso', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const auth = useAuthStore();
    auth.setAccessToken('a1');

    await auth.logout();

    expect(auth.accessToken).toBeNull();
  });
});
