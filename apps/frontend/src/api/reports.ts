import { api, ApiError } from './client';

// RF-16 · segnalazioni (utenti) e moderazione (admin). Testi di motivi e tipi in `it.json` (`reports.*`).

export type ReportTarget = 'PROGETTO' | 'PROFILO' | 'PROVA' | 'MESSAGGIO';
export type ReportStatus = 'APERTA' | 'ARCHIVIATA' | 'CONTENUTO_NASCOSTO' | 'AUTORE_SOSPESO';

/** Motivi della lista nella finestra "Segnala": gli stessi del backend (`REPORT_REASONS`). */
export const REPORT_REASONS = ['SPAM', 'LINGUAGGIO_OFFENSIVO', 'CONTENUTO_INAPPROPRIATO', 'FALSO_O_INGANNEVOLE', 'ALTRO'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_STATUSES: ReportStatus[] = ['APERTA', 'ARCHIVIATA', 'CONTENUTO_NASCOSTO', 'AUTORE_SOSPESO'];
export const REPORT_TARGETS: ReportTarget[] = ['PROGETTO', 'PROFILO', 'PROVA', 'MESSAGGIO'];
export const DETAILS_MAX = 500;

export interface NewReport {
  targetType: ReportTarget;
  targetId: string;
  reason: ReportReason;
  details?: string;
}

/** Una riga della coda: un contenuto con quante segnalazioni ha. */
export interface QueueItem {
  targetType: ReportTarget;
  targetId: string;
  label: string;
  hidden: boolean;
  count: number;
  latestReportId: string;
  latestReason: string;
  latestAt: string;
}

export interface PreviewMessage {
  id: string;
  sender: string;
  body: string | null;
  createdAt: string;
  hidden: boolean;
  reported: boolean;
  attachments: string[];
}

export interface ReportDetail {
  targetType: ReportTarget;
  targetId: string;
  hidden: boolean;
  author: { id: string; name: string; status: string };
  preview: { kind: ReportTarget; title: string; text: string | null; imageUrl: string | null; messages: PreviewMessage[] };
  reports: {
    id: string;
    reason: string;
    details: string | null;
    status: ReportStatus;
    createdAt: string;
    reporter: { id: string; name: string };
  }[];
}

const post = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export function createReport(report: NewReport) {
  const details = report.details?.trim();
  return api<{ id: string; status: ReportStatus }>('/reports', post({ ...report, details: details || undefined }));
}

export function listReports(filter: { status?: ReportStatus; targetType?: ReportTarget }) {
  const search = new URLSearchParams();
  if (filter.status) search.set('status', filter.status);
  if (filter.targetType) search.set('targetType', filter.targetType);
  const text = search.toString();
  return api<QueueItem[]>(`/admin/reports${text ? `?${text}` : ''}`);
}

export const getReport = (id: string) => api<ReportDetail>(`/admin/reports/${id}`);

export const archiveReport = (id: string, reason?: string) =>
  api<void>(`/admin/reports/${id}/archive`, post(reason ? { reason } : {}));
export const hideReported = (id: string, reason: string) => api<void>(`/admin/reports/${id}/hide`, post({ reason }));
export const suspendReportedAuthor = (id: string, reason: string) =>
  api<void>(`/admin/reports/${id}/suspend-author`, post({ reason }));
export const restoreReported = (id: string, reason: string) => api<void>(`/admin/reports/${id}/restore`, post({ reason }));

/** Contenuti che l'admin nasconde anche senza segnalazione (i messaggi solo da una segnalazione). */
export type DirectTarget = Exclude<ReportTarget, 'MESSAGGIO'>;
export const hideContent = (targetType: DirectTarget, targetId: string, reason: string) =>
  api<void>('/admin/moderation/hide', post({ targetType, targetId, reason }));
export const restoreContent = (targetType: DirectTarget, targetId: string, reason: string) =>
  api<void>('/admin/moderation/restore', post({ targetType, targetId, reason }));

const KNOWN_ERRORS = new Set([
  'CANNOT_REPORT_OWN',
  'ALREADY_REPORTED',
  'TARGET_NOT_FOUND',
  'REPORT_NOT_FOUND',
  'REPORT_ALREADY_HANDLED',
  'ALREADY_HIDDEN',
  'NOT_HIDDEN',
  'LAST_ADMIN',
  'USER_NOT_ACTIVE',
  'CANNOT_TARGET_SELF',
  'FORBIDDEN',
  'REASON_REQUIRED',
  'REASON_INVALID',
  'DETAILS_TOO_LONG',
]);

/** Chiave del testo d'errore in `it.json` (`reports.errors.*`): il codice del backend o "generico". */
export function reportErrorKey(err: unknown): string {
  if (err instanceof ApiError && KNOWN_ERRORS.has(err.code)) return `reports.errors.${err.code}`;
  return 'reports.errors.generic';
}
