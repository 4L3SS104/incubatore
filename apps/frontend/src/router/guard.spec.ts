import { describe, expect, it } from 'vitest';
import type { CurrentUser } from '@/stores/auth';
import { resolveAccess } from './guard';

const studente: CurrentUser = { id: '1', firstName: 'Giulia', lastName: 'Bianchi', role: 'STUDENTE' };
const admin: CurrentUser = { id: '2', firstName: 'Segreteria', lastName: 'Nido', role: 'ADMIN' };

describe('resolveAccess', () => {
  it("manda l'ospite al login ricordando la pagina", () => {
    expect(resolveAccess({ meta: { auth: true }, fullPath: '/esplora' }, null)).toEqual({
      name: 'login',
      query: { redirect: '/esplora' },
    });
  });

  it('chi è loggato non rivede la pagina di accesso', () => {
    expect(resolveAccess({ meta: { guest: true }, fullPath: '/accedi' }, studente)).toEqual({ name: 'home' });
  });

  it("uno studente non entra nell'area admin", () => {
    expect(resolveAccess({ meta: { auth: true, roles: ['ADMIN'] }, fullPath: '/admin' }, studente)).toEqual({ name: 'home' });
  });

  it("l'admin non usa la chat", () => {
    expect(resolveAccess({ meta: { auth: true, roles: ['STUDENTE', 'DOCENTE'] }, fullPath: '/chat' }, admin)).toEqual({
      name: 'admin-dashboard',
    });
  });

  it('lascia passare chi ha il ruolo giusto', () => {
    expect(resolveAccess({ meta: { auth: true }, fullPath: '/' }, studente)).toBe(true);
  });
});
