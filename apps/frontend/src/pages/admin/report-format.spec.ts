import { describe, expect, it } from 'vitest';
import type { ReportDetail } from '@/api/reports';
import { availableActions, targetLink } from './report-format';

const detail = (over: Partial<ReportDetail> = {}): ReportDetail => ({
  targetType: 'PROGETTO',
  targetId: 'p1',
  hidden: false,
  author: { id: 'u9', name: 'Paolo Galli', status: 'ATTIVO' },
  preview: { kind: 'PROGETTO', title: 'Bot orari treni', text: null, imageUrl: null, messages: [] },
  reports: [
    { id: 'r1', reason: 'SPAM', details: null, status: 'APERTA', createdAt: '2026-12-15T09:00:00.000Z', reporter: { id: 'u1', name: 'Marco Rossi' } },
  ],
  ...over,
});

describe('pagina Segnalazioni (RF-16)', () => {
  it('link al contenuto: progetto, profilo; la prova porta al profilo del suo autore; il messaggio nessun link', () => {
    expect(targetLink(detail())).toEqual({ name: 'project-detail', params: { id: 'p1' } });
    expect(targetLink(detail({ targetType: 'PROFILO', targetId: 'u9' }))).toEqual({ name: 'user-profile', params: { id: 'u9' } });
    expect(targetLink(detail({ targetType: 'PROVA', targetId: 'pr1' }))).toEqual({ name: 'user-profile', params: { id: 'u9' } });
    expect(targetLink(detail({ targetType: 'MESSAGGIO', targetId: 'm1' }))).toBeNull();
  });

  it('azioni: con segnalazioni aperte archivia, nascondi e sospendi; sospendi solo se l’autore è attivo', () => {
    expect(availableActions(detail())).toEqual({ archive: true, hide: true, suspend: true, restore: false });
    expect(availableActions(detail({ author: { id: 'u9', name: 'Paolo Galli', status: 'SOSPESO' } })).suspend).toBe(false);
  });

  it('contenuto già nascosto: si può ripristinare, non nascondere di nuovo', () => {
    expect(availableActions(detail({ hidden: true }))).toEqual({ archive: true, hide: false, suspend: true, restore: true });
  });

  it('nessuna segnalazione aperta (già gestite): solo ripristina, se nascosto', () => {
    const handled = detail({ hidden: true, reports: [{ ...detail().reports[0], status: 'CONTENUTO_NASCOSTO' }] });
    expect(availableActions(handled)).toEqual({ archive: false, hide: false, suspend: false, restore: true });
  });
});
