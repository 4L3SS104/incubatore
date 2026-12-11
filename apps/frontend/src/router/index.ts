import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { resolveAccess } from './guard';
import { routes } from './routes';

export const router = createRouter({
  history: createWebHistory(),
  routes,
});

let restored = false;

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  // Prima navigazione: l'access token è in memoria e si è perso con la ricarica.
  if (!restored) {
    restored = true;
    await auth.refresh();
  }
  return resolveAccess(to, auth.user);
});
