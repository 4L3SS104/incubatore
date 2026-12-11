import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router';
import type { CurrentUser } from '@/stores/auth';

/**
 * Decide dove può andare chi naviga. Funzione pura, così si testa senza router.
 * Restituisce `true` se può proseguire, altrimenti la rotta di destinazione.
 */
export function resolveAccess(
  to: Pick<RouteLocationNormalized, 'meta' | 'fullPath'>,
  user: CurrentUser | null,
): true | RouteLocationRaw {
  const needsAuth = to.meta.auth ?? false;
  if (needsAuth && !user) return { name: 'login', query: { redirect: to.fullPath } };
  if (to.meta.guest && user) return { name: 'home' };
  if (user && to.meta.roles && !to.meta.roles.includes(user.role)) {
    return user.role === 'ADMIN' ? { name: 'admin-dashboard' } : { name: 'home' };
  }
  return true;
}
