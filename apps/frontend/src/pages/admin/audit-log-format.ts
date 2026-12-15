import type { RouteLocationRaw } from 'vue-router';
import type { AuditLogEntry } from '@/api/admin';

type Translate = (key: string) => string;
type HasKey = (key: string) => boolean;

/** Nome leggibile dell'azione (`admin.log.actions.*` in it.json); se manca, il codice. */
export function auditActionLabel(action: string, t: Translate, te: HasKey): string {
  const key = `admin.log.actions.${action}`;
  return te(key) ? t(key) : action;
}

/** Su cosa ha agito l'admin: il nome salvato nei dettagli, altrimenti l'email, altrimenti tipo e id corto. */
export function auditTarget(entry: Pick<AuditLogEntry, 'details' | 'targetType' | 'targetId'>): string {
  const details = entry.details ?? {};
  for (const field of ['name', 'email']) {
    const value = details[field];
    if (typeof value === 'string' && value) return value;
  }
  return `${entry.targetType} ${entry.targetId.slice(0, 8)}`;
}

/** Dove porta il "su cosa" del log: profilo, progetto, pagina domini; null se non c'è una pagina. */
export function auditTargetLink(entry: Pick<AuditLogEntry, 'targetType' | 'targetId'>): RouteLocationRaw | null {
  switch (entry.targetType) {
    case 'user':
      return { name: 'user-profile', params: { id: entry.targetId } };
    case 'project':
      return { name: 'project-detail', params: { id: entry.targetId } };
    case 'domain':
      return { name: 'admin-domains' };
    case 'skill':
    case 'skill_area':
    case 'study_path':
      return { name: 'admin-catalogs' };
    default:
      return null;
  }
}

/** Intervallo di giorni (ora locale) → limiti in UTC ISO, compresi: dall'inizio del primo giorno alla fine dell'ultimo. */
export function dayRangeToIso(range: (Date | null)[] | null | undefined): { from: string | null; to: string | null } {
  const [start, end] = range ?? [];
  const from = start ? new Date(start.getFullYear(), start.getMonth(), start.getDate()) : null;
  const last = end ?? start;
  const to = last ? new Date(last.getFullYear(), last.getMonth(), last.getDate(), 23, 59, 59, 999) : null;
  return { from: from?.toISOString() ?? null, to: to?.toISOString() ?? null };
}

/** Dettaglio breve dell'azione: "Studente → Docente" per il ruolo, "disattivato" per un dominio; altrimenti null. */
export function auditDetail(entry: Pick<AuditLogEntry, 'action' | 'details'>, t: Translate, te: HasKey): string | null {
  const details = entry.details ?? {};
  const label = (key: string) => (te(key) ? t(key) : null);
  if (entry.action === 'RUOLO_CAMBIATO' && typeof details.from === 'string' && typeof details.to === 'string') {
    return `${label(`admin.users.roles.${details.from}`) ?? details.from} → ${label(`admin.users.roles.${details.to}`) ?? details.to}`;
  }
  if (entry.action === 'DOMINIO_MODIFICATO' && typeof details.change === 'string') {
    return label(`admin.log.changes.${details.change}`) ?? details.change;
  }
  return null;
}
