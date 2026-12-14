import type { RouteLocationNormalized, RouteLocationRaw } from 'vue-router';
import type { CurrentUser } from '@/stores/auth';

export interface AccessOptions {
  /** L'onboarding è già stato proposto in questa sessione: l'utente può saltarlo. */
  onboardingPrompted?: boolean;
}

/** Pagina iniziale di chi è loggato: l'admin va all'area admin, gli altri alla home. */
export function homeFor(user: Pick<CurrentUser, 'role'>): RouteLocationRaw {
  return user.role === 'ADMIN' ? { name: 'admin-dashboard' } : { name: 'home' };
}

/**
 * Dove andare dopo il login: la pagina chiesta prima (`?redirect=`), se è un percorso interno,
 * altrimenti la pagina iniziale del ruolo. Un `redirect` verso un altro sito (`//…`, `https://…`) si ignora.
 */
export function afterLogin(user: Pick<CurrentUser, 'role'>, redirect: unknown): RouteLocationRaw {
  if (typeof redirect === 'string' && redirect.startsWith('/') && !redirect.startsWith('//')) return redirect;
  return homeFor(user);
}

/**
 * Decide dove può andare chi naviga. Funzione pura, così si testa senza router.
 * Restituisce `true` se può proseguire, altrimenti la rotta di destinazione.
 * Serve solo all'esperienza d'uso: i permessi veri li controlla il backend.
 */
export function resolveAccess(
  to: Pick<RouteLocationNormalized, 'meta' | 'fullPath' | 'name'>,
  user: CurrentUser | null,
  options: AccessOptions = {},
): true | RouteLocationRaw {
  const needsAuth = to.meta.auth ?? false;
  if (needsAuth && !user) return { name: 'login', query: { redirect: to.fullPath } };
  if (!user) return true;

  if (to.meta.guest) return homeFor(user);
  if (to.meta.roles && !to.meta.roles.includes(user.role)) return homeFor(user);

  // Primo accesso: si propone l'onboarding una volta; l'admin non ha un profilo da completare.
  const needsOnboarding = user.role !== 'ADMIN' && !user.onboardingDoneAt && !options.onboardingPrompted;
  if (needsAuth && needsOnboarding && to.name !== 'onboarding') return { name: 'onboarding' };

  return true;
}
