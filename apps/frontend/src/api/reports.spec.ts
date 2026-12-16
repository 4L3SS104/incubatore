import { beforeEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from './client';
import {
  REPORT_REASONS,
  archiveReport,
  createReport,
  getReport,
  hideContent,
  hideReported,
  listReports,
  reportErrorKey,
  restoreContent,
  restoreReported,
  suspendReportedAuthor,
} from './reports';

vi.mock('./client', async (importOriginal) => ({ ...(await importOriginal<typeof import('./client')>()), api: vi.fn() }));

const ID = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';

describe('segnalazioni, client API (RF-16)', () => {
  beforeEach(() => vi.mocked(api).mockReset());
  const calls = () => vi.mocked(api).mock.calls.map(([url, init]) => [url, init?.method ?? 'GET', init?.body ?? null]);

  it('i motivi della lista sono quelli del backend', () => {
    expect(REPORT_REASONS).toEqual(['SPAM', 'LINGUAGGIO_OFFENSIVO', 'CONTENUTO_INAPPROPRIATO', 'FALSO_O_INGANNEVOLE', 'ALTRO']);
  });

  it('segnalare: dettagli solo se scritti', async () => {
    await createReport({ targetType: 'PROGETTO', targetId: ID, reason: 'SPAM', details: '  Link sospetti ' });
    await createReport({ targetType: 'PROVA', targetId: ID, reason: 'ALTRO', details: '   ' });
    expect(calls()).toEqual([
      ['/reports', 'POST', JSON.stringify({ targetType: 'PROGETTO', targetId: ID, reason: 'SPAM', details: 'Link sospetti' })],
      ['/reports', 'POST', JSON.stringify({ targetType: 'PROVA', targetId: ID, reason: 'ALTRO' })],
    ]);
  });

  it('coda e dettaglio dell’admin', async () => {
    await listReports({});
    await listReports({ status: 'ARCHIVIATA', targetType: 'PROFILO' });
    await getReport(ID);
    expect(calls()).toEqual([
      ['/admin/reports', 'GET', null],
      ['/admin/reports?status=ARCHIVIATA&targetType=PROFILO', 'GET', null],
      [`/admin/reports/${ID}`, 'GET', null],
    ]);
  });

  it('moderazione diretta: tipo, contenuto e motivo nel corpo', async () => {
    await hideContent('PROGETTO', ID, 'Offensivo');
    await restoreContent('PROVA', ID, 'Errore');
    expect(calls()).toEqual([
      ['/admin/moderation/hide', 'POST', JSON.stringify({ targetType: 'PROGETTO', targetId: ID, reason: 'Offensivo' })],
      ['/admin/moderation/restore', 'POST', JSON.stringify({ targetType: 'PROVA', targetId: ID, reason: 'Errore' })],
    ]);
  });

  it('azioni dell’admin con il motivo (archivia anche senza)', async () => {
    await archiveReport(ID);
    await archiveReport(ID, 'Non viola le regole');
    await hideReported(ID, 'Offensivo');
    await suspendReportedAuthor(ID, 'Spam ripetuto');
    await restoreReported(ID, 'Errore');
    expect(calls()).toEqual([
      [`/admin/reports/${ID}/archive`, 'POST', '{}'],
      [`/admin/reports/${ID}/archive`, 'POST', JSON.stringify({ reason: 'Non viola le regole' })],
      [`/admin/reports/${ID}/hide`, 'POST', JSON.stringify({ reason: 'Offensivo' })],
      [`/admin/reports/${ID}/suspend-author`, 'POST', JSON.stringify({ reason: 'Spam ripetuto' })],
      [`/admin/reports/${ID}/restore`, 'POST', JSON.stringify({ reason: 'Errore' })],
    ]);
  });

  it('errori noti con il loro testo, gli altri generici', () => {
    for (const code of ['CANNOT_REPORT_OWN', 'ALREADY_REPORTED', 'TARGET_NOT_FOUND', 'REPORT_ALREADY_HANDLED', 'NOT_HIDDEN', 'LAST_ADMIN']) {
      expect(reportErrorKey(new ApiError(409, { code }))).toBe(`reports.errors.${code}`);
    }
    expect(reportErrorKey(new ApiError(400, { message: ['REASON_REQUIRED'] }))).toBe('reports.errors.REASON_REQUIRED');
    expect(reportErrorKey(new ApiError(500, {}))).toBe('reports.errors.generic');
  });
});
