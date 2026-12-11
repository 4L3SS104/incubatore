import { defineStore } from 'pinia';
import { computed, ref } from 'vue';

export type UserRole = 'STUDENTE' | 'DOCENTE' | 'ADMIN';

export interface CurrentUser {
  id: string;
  firstName: string;
  lastName: string;
  role: UserRole;
}

/**
 * Access token solo in memoria (mai in localStorage).
 * Alla ricarica della pagina si recupera con /auth/refresh (cookie httpOnly).
 */
export const useAuthStore = defineStore('auth', () => {
  const accessToken = ref<string | null>(null);
  const user = ref<CurrentUser | null>(null);
  const isLoggedIn = computed(() => accessToken.value !== null);

  function setSession(token: string, me: CurrentUser) {
    accessToken.value = token;
    user.value = me;
  }

  function clear() {
    accessToken.value = null;
    user.value = null;
  }

  async function refresh(): Promise<boolean> {
    // TODO: collegare a POST /api/auth/refresh quando c'è il modulo auth nel backend.
    const res = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' }).catch(() => null);
    if (!res?.ok) {
      clear();
      return false;
    }
    const body = (await res.json()) as { accessToken: string; user: CurrentUser };
    setSession(body.accessToken, body.user);
    return true;
  }

  return { accessToken, user, isLoggedIn, setSession, clear, refresh };
});
