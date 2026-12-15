import { describe, expect, it } from 'vitest';
import { auditActionLabel, auditDetail, auditTarget, auditTargetLink, dayRangeToIso } from './audit-log-format';

describe('audit-log-format', () => {
  const labels: Record<string, string> = { 'admin.log.actions.ACCOUNT_APPROVATO': 'Account approvato' };
  const t = (k: string) => labels[k] ?? k;
  const te = (k: string) => k in labels;

  it('azione tradotta, oppure il codice se manca il testo', () => {
    expect(auditActionLabel('ACCOUNT_APPROVATO', t, te)).toBe('Account approvato');
    expect(auditActionLabel('NUOVA_AZIONE', t, te)).toBe('NUOVA_AZIONE');
  });

  it('oggetto: nome, poi email, poi tipo e id corto', () => {
    const base = { targetType: 'user', targetId: '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d' };
    expect(auditTarget({ ...base, details: { name: 'Giulia Rossi', email: 'g@its.it' } })).toBe('Giulia Rossi');
    expect(auditTarget({ ...base, details: { email: 'g@its.it' } })).toBe('g@its.it');
    expect(auditTarget({ ...base, details: null })).toBe('user 1c7d2e54');
  });
});

describe('audit-log-format · RF-03', () => {
  const labels: Record<string, string> = {
    'admin.users.roles.STUDENTE': 'Studente',
    'admin.users.roles.DOCENTE': 'Docente',
    'admin.log.changes.DISATTIVATO': 'disattivato',
  };
  const t = (k: string) => labels[k] ?? k;
  const te = (k: string) => k in labels;

  it('link: profilo, progetto, domini, cataloghi; nessuno per tipi sconosciuti', () => {
    const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
    expect(auditTargetLink({ targetType: 'user', targetId: id })).toEqual({ name: 'user-profile', params: { id } });
    expect(auditTargetLink({ targetType: 'project', targetId: id })).toEqual({ name: 'project-detail', params: { id } });
    expect(auditTargetLink({ targetType: 'domain', targetId: id })).toEqual({ name: 'admin-domains' });
    expect(auditTargetLink({ targetType: 'skill', targetId: id })).toEqual({ name: 'admin-catalogs' });
    expect(auditTargetLink({ targetType: 'altro', targetId: id })).toBeNull();
  });

  it('dettaglio: cambio di ruolo e modifica del dominio', () => {
    expect(auditDetail({ action: 'RUOLO_CAMBIATO', details: { from: 'STUDENTE', to: 'DOCENTE' } }, t, te)).toBe(
      'Studente → Docente',
    );
    expect(auditDetail({ action: 'DOMINIO_MODIFICATO', details: { change: 'DISATTIVATO' } }, t, te)).toBe('disattivato');
    expect(auditDetail({ action: 'ACCOUNT_SOSPESO', details: {} }, t, te)).toBeNull();
  });

  it('intervallo di giorni: inizio del primo e fine dell\'ultimo, in ora locale', () => {
    const { from, to } = dayRangeToIso([new Date(2026, 11, 1, 15), new Date(2026, 11, 14, 9)]);
    expect(new Date(from!).getTime()).toBe(new Date(2026, 11, 1).getTime());
    expect(new Date(to!).getTime()).toBe(new Date(2026, 11, 14, 23, 59, 59, 999).getTime());
    // un giorno solo (secondo estremo non ancora scelto): tutto quel giorno
    const single = dayRangeToIso([new Date(2026, 11, 5), null]);
    expect(new Date(single.to!).getTime()).toBe(new Date(2026, 11, 5, 23, 59, 59, 999).getTime());
    expect(dayRangeToIso(null)).toEqual({ from: null, to: null });
  });
});
