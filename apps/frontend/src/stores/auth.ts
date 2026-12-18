import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { api } from '@/api/client';
import type { AccountStatus } from '@/api/auth';

export type UserRole = 'STUDENTE' | 'DOCENTE' | 'ADMIN';

/** Utente loggato, come lo restituisce `GET /api/auth/me`. */
export interface CurrentUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  status: AccountStatus;
  /** UTC ISO 8601; `null` = onboarding non ancora fatto. */
  onboardingDoneAt: string | null;
  /** Foto profilo; `null` = si mostrano le iniziali. */
  avatarUrl: string | null;
}

interface AccessToken {
  accessToken: string;
}

/**
 * Sessione dell'utente (RF-04, ADR-005).
 * Access token solo in memoria (mai in localStorage): alla ricarica della pagina
 * si recupera con `POST /auth/refresh`, che usa il cookie httpOnly.
 */
export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(null);
  const user = ref<CurrentUser | null>(null);
  /** Diventa `true` dopo il primo tentativo di refresh all'avvio: fino ad allora l'app mostra uno spinner. */
  const ready = ref(false);
  /** L'onboarding si propone una volta sola per sessione: poi l'utente può saltarlo. */
  const onboardingPrompted = ref(false);
  const isLoggedIn = computed(() => user.value !== null);

  function clear() {
    accessToken.value = null;
    user.value = null;
    onboardingPrompted.value = false;
  }

  /** Salva il token e carica l'utente. `retry = false`: un 401 su /me non deve far partire un altro refresh. */
  async function startSession(token: string) {
    accessToken.value = token;
    user.value = await api<CurrentUser>('/auth/me', {}, false);
  }

  async function login(email: string, password: string): Promise<CurrentUser> {
    const { accessToken: token } = await api<AccessToken>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    await startSession(token);
    return user.value!;
  }

  /**
   * Una sola richiesta di refresh alla volta. Il refresh token ruota a ogni uso:
   * due richieste insieme manderebbero lo stesso cookie due volte, e il backend
   * lo prenderebbe per un furto chiudendo tutte le sessioni.
   */
  let refreshing: Promise<boolean> | null = null;

  function refresh(): Promise<boolean> {
    refreshing ??= (async () => {
      try {
        const { accessToken: token } = await api<AccessToken>('/auth/refresh', { method: 'POST' });
        await startSession(token);
        return true;
      } catch {
        clear();
        return false;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  /** Primo refresh all'avvio dell'app: ricaricando la pagina si resta loggati. */
  async function restore() {
    if (ready.value) return;
    await refresh();
    ready.value = true;
  }

  /** Il logout riesce sempre: anche se il server non risponde, la sessione locale si chiude. */
  async function logout() {
    try {
      await api<void>('/auth/logout', { method: 'POST' });
    } catch {
      // Il cookie resta, ma senza access token l'utente è comunque fuori.
    } finally {
      clear();
    }
  }

  /** Dopo il cambio password il backend manda un access token nuovo (le altre sessioni sono chiuse). */
  function setAccessToken(token: string) {
    accessToken.value = token;
  }

  return {
    accessToken,
    user,
    ready,
    onboardingPrompted,
    isLoggedIn,
    login,
    logout,
    refresh,
    restore,
    clear,
    setAccessToken,
  };
});
