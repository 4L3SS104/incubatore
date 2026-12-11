import { useAuthStore } from '@/stores/auth';

/**
 * Rotte dove un 401 NON vuol dire "sessione scaduta":
 * login (credenziali errate) e refresh (cookie non valido). Lì non si prova il refresh.
 */
const NO_REFRESH_PATHS = ['/auth/login', '/auth/refresh'];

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

  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers, credentials: 'include' });
  } catch {
    // fetch fallisce solo se la richiesta non parte o non torna (rete assente, server spento).
    throw new ApiError(0, { code: 'NETWORK_ERROR' });
  }

  if (res.status === 401 && retry && !NO_REFRESH_PATHS.includes(path) && (await auth.refresh())) {
    return api<T>(path, init, false);
  }
  if (!res.ok) throw new ApiError(res.status, await readJson(res));
  return (res.status === 204 ? undefined : await res.json()) as T;
}

/** Legge il corpo come JSON; se non lo è (es. pagina HTML di errore di nginx) restituisce null. */
async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

/**
 * Errore di una chiamata al backend. `code` è il codice da tradurre con `it.json`
 * (es. `errors.ACCOUNT_SUSPENDED`); `codes` li contiene tutti (gli errori di validazione possono essere più di uno).
 *
 * Il backend usa due formati:
 * - errori dei servizi: `{ statusCode, code: 'ACCOUNT_SUSPENDED', message, reason?: '...' }`
 * - errori di validazione dei DTO: `{ message: ['PASSWORD_TOO_WEAK', ...], statusCode: 400 }`
 */
export class ApiError extends Error {
  readonly codes: string[];
  readonly reason?: string;

  constructor(
    public readonly status: number,
    body: unknown,
  ) {
    const { codes, reason } = parseErrorBody(body);
    super(codes[0]);
    this.name = 'ApiError';
    this.codes = codes;
    this.reason = reason;
  }

  get code(): string {
    return this.codes[0];
  }
}

function parseErrorBody(body: unknown): { codes: string[]; reason?: string } {
  const b = (body ?? {}) as { code?: unknown; reason?: unknown; message?: unknown };
  const reason = typeof b.reason === 'string' ? b.reason : undefined;
  if (typeof b.code === 'string') return { codes: [b.code], reason };
  if (Array.isArray(b.message) && b.message.length > 0) return { codes: b.message.map(String) };
  return { codes: ['UNKNOWN_ERROR'] };
}
