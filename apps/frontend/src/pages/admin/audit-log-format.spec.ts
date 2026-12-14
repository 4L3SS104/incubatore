import { describe, expect, it } from 'vitest';
import { auditActionLabel, auditTarget } from './audit-log-format';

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
