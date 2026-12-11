import { useAuthStore } from '@/stores/auth';

/**
 * Wrapper di fetch verso il backend (/api).
 * Manda l'access token e, se scaduto (401), prova una volta /auth/refresh
 * (il refresh token sta nel cookie httpOnly) e ripete la richiesta.
 */
export async function api<T>(path: string, init: RequestInit = {}, retry = true): Promise<T> {
  const auth = useAuthStore();
  const headers = new Headers(init.headers);
  if (auth.accessToken) headers.set('Authorization', `Bearer ${auth.accessToken}`);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');

  const res = await fetch(`/api${path}`, { ...init, headers, credentials: 'include' });
  if (res.status === 401 && retry && (await auth.refresh())) {
    return api<T>(path, init, false);
  }
  if (!res.ok) throw new ApiError(res.status, await res.text());
  return (res.status === 204 ? undefined : await res.json()) as T;
}

export class ApiError extends Error {
  /** Codice stabile mandato dal backend (es. `EMAIL_ALREADY_REGISTERED`), da tradurre con it.json. */
  public readonly code: string | null;

  constructor(
    public readonly status: number,
    body: string,
  ) {
    super(body || `HTTP ${status}`);
    this.code = parseCode(body);
  }
}

function parseCode(body: string): string | null {
  try {
    const parsed: unknown = JSON.parse(body);
    const code = (parsed as { code?: unknown } | null)?.code;
    return typeof code === 'string' ? code : null;
  } catch {
    return null;
  }
}
