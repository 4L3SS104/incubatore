import { describe, expect, it } from 'vitest';
import type { ProjectLogEntry } from '@/api/projects';
import { i18n } from '@/i18n';
import { logEntryText } from './log-format';

const t = i18n.global.t as unknown as (key: string, params?: Record<string, unknown>) => string;
const giulia = { id: 'u1', firstName: 'Giulia', lastName: 'Bianchi', role: 'STUDENTE', availability: 'DISPONIBILE', avatarUrl: null } as const;
const entry = (over: Partial<ProjectLogEntry>): ProjectLogEntry => ({
  id: 'l1',
  action: 'CAMBIO_STATO',
  actor: giulia,
  targetUser: null,
  roleTitle: null,
  reason: null,
  fromStatus: null,
  toStatus: null,
  oldSeats: null,
  newSeats: null,
  createdAt: '2026-12-14T10:00:00Z',
  ...over,
});

describe('logEntryText', () => {
  it('cambio di stato con i nomi degli stati', () => {
    expect(logEntryText(entry({ fromStatus: 'APERTO', toStatus: 'IN_LAVORAZIONE' }), t)).toBe(
      'Giulia Bianchi ha cambiato lo stato da Aperto a In lavorazione',
    );
  });

  it('cambio posti con il ruolo', () => {
    expect(logEntryText(entry({ action: 'POSTI_MODIFICATI', roleTitle: 'Grafico', oldSeats: 2, newSeats: 3 }), t)).toBe(
      'Giulia Bianchi ha cambiato i posti di «Grafico» da 2 a 3',
    );
  });

  it('ogni azione ha il suo testo', () => {
    for (const action of ['INGRESSO', 'RIMOZIONE', 'USCITA', 'PASSAGGIO_PROPRIETA', 'ELIMINAZIONE'] as const) {
      const text = logEntryText(entry({ action, targetUser: giulia, roleTitle: 'Grafico' }), t);
      expect(text).not.toContain('projects.log');
    }
  });
});
