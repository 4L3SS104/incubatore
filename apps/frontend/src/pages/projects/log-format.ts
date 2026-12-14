import type { ProjectLogEntry, UserChipData } from '@/api/projects';

type Translate = (key: string, params?: Record<string, unknown>) => string;

const name = (u: UserChipData | null) => (u ? `${u.firstName} ${u.lastName}` : '');

/** Frase dello Storico per una riga di `project_logs` (testi in it.json, `projects.log.*`). */
export function logEntryText(entry: ProjectLogEntry, t: Translate): string {
  const params = {
    actor: name(entry.actor),
    target: name(entry.targetUser),
    role: entry.roleTitle ?? '',
    from: entry.fromStatus ? t(`projectStatus.${entry.fromStatus}`) : '',
    to: entry.toStatus ? t(`projectStatus.${entry.toStatus}`) : '',
    oldSeats: entry.oldSeats ?? 0,
    newSeats: entry.newSeats ?? 0,
  };
  if (entry.action === 'INGRESSO' && !entry.roleTitle) return t('projects.log.INGRESSO_NO_ROLE', params);
  return t(`projects.log.${entry.action}`, params);
}
