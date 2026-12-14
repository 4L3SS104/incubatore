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
