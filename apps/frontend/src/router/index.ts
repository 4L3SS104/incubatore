import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { resolveAccess } from './guard';
import { routes } from './routes';

export const router = createRouter({
  history: createWebHistory(),
  routes,
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  // Prima navigazione: l'access token stava in memoria e si è perso con la ricarica.
  await auth.restore();

  const result = resolveAccess(to, auth.user, { onboardingPrompted: auth.onboardingPrompted });
  // L'onboarding si propone una volta sola: dopo, l'utente può andare altrove.
  if (to.name === 'onboarding' || (typeof result === 'object' && 'name' in result && result.name === 'onboarding')) {
    auth.onboardingPrompted = true;
  }
  return result;
});
