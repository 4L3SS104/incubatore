import { describe, expect, it } from 'vitest';
import type { CurrentUser } from '@/stores/auth';
import { afterLogin, resolveAccess } from './guard';

const studente: CurrentUser = {
  id: '1',
  email: 'giulia.bianchi@studenti.itsincom.it',
  firstName: 'Giulia',
  lastName: 'Bianchi',
  role: 'STUDENTE',
  status: 'ATTIVO',
  onboardingDoneAt: '2026-12-10T09:00:00.000Z',
  avatarUrl: null,
};
const nuovo: CurrentUser = { ...studente, id: '3', onboardingDoneAt: null };
const admin: CurrentUser = {
  ...studente,
  id: '2',
  email: 'admin@itsincom.it',
  firstName: 'Segreteria',
  lastName: 'Nido',
  role: 'ADMIN',
  onboardingDoneAt: null,
};

describe('resolveAccess', () => {
  it("manda l'ospite al login ricordando la pagina", () => {
    expect(resolveAccess({ meta: { auth: true }, fullPath: '/esplora', name: 'explore' }, null)).toEqual({
      name: 'login',
      query: { redirect: '/esplora' },
    });
  });

  it("l'ospite vede le pagine di accesso", () => {
    expect(resolveAccess({ meta: { guest: true }, fullPath: '/accedi', name: 'login' }, null)).toBe(true);
  });

  it('chi è loggato non rivede la pagina di accesso', () => {
    expect(resolveAccess({ meta: { guest: true }, fullPath: '/accedi', name: 'login' }, studente)).toEqual({
      name: 'home',
    });
  });

  it("l'admin loggato che apre /accedi va all'area admin", () => {
    expect(resolveAccess({ meta: { guest: true }, fullPath: '/accedi', name: 'login' }, admin)).toEqual({
      name: 'admin-dashboard',
    });
  });

  it("uno studente non entra nell'area admin", () => {
    expect(
      resolveAccess({ meta: { auth: true, roles: ['ADMIN'] }, fullPath: '/admin', name: 'admin-dashboard' }, studente),
    ).toEqual({ name: 'home' });
  });

  it("l'admin non usa la chat", () => {
    expect(
      resolveAccess({ meta: { auth: true, roles: ['STUDENTE', 'DOCENTE'] }, fullPath: '/chat', name: 'chat' }, admin),
    ).toEqual({ name: 'admin-dashboard' });
  });

  it('lascia passare chi ha il ruolo giusto', () => {
    expect(resolveAccess({ meta: { auth: true }, fullPath: '/', name: 'home' }, studente)).toBe(true);
  });

  it("primo accesso: l'utente senza onboarding va a /benvenuto", () => {
    expect(resolveAccess({ meta: { auth: true }, fullPath: '/', name: 'home' }, nuovo)).toEqual({ name: 'onboarding' });
  });

  it("onboarding già proposto in questa sessione: l'utente può saltarlo", () => {
    expect(
      resolveAccess({ meta: { auth: true }, fullPath: '/', name: 'home' }, nuovo, { onboardingPrompted: true }),
    ).toBe(true);
  });

  it("la pagina di onboarding stessa non rimanda all'onboarding (niente ciclo)", () => {
    expect(
      resolveAccess({ meta: { auth: true, roles: ['STUDENTE', 'DOCENTE'] }, fullPath: '/benvenuto', name: 'onboarding' }, nuovo),
    ).toBe(true);
  });

  it("l'admin non ha onboarding", () => {
    expect(
      resolveAccess({ meta: { auth: true, roles: ['ADMIN'] }, fullPath: '/admin', name: 'admin-dashboard' }, admin),
    ).toBe(true);
  });
});

describe('afterLogin', () => {
  it("l'admin va a /admin, l'utente alla home", () => {
    expect(afterLogin(admin, undefined)).toEqual({ name: 'admin-dashboard' });
    expect(afterLogin(studente, undefined)).toEqual({ name: 'home' });
  });

  it('torna alla pagina chiesta prima del login', () => {
    expect(afterLogin(studente, '/progetti/42')).toBe('/progetti/42');
  });

  it('ignora un redirect verso un altro sito', () => {
    expect(afterLogin(studente, '//sito-cattivo.it')).toEqual({ name: 'home' });
    expect(afterLogin(studente, 'https://sito-cattivo.it')).toEqual({ name: 'home' });
  });
});
