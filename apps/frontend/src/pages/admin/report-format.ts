import type { RouteLocationRaw } from 'vue-router';
import type { ReportDetail } from '@/api/reports';

/**
 * RF-16, pagina Segnalazioni (AD6): link al contenuto e azioni da mostrare.
 * I permessi veri li controlla il backend; qui si decide solo cosa far vedere.
 */

/** Dove si vede il contenuto: la prova sta nel profilo del suo autore; un messaggio della chat non ha una pagina. */
export function targetLink(d: ReportDetail): RouteLocationRaw | null {
  switch (d.targetType) {
    case 'PROGETTO':
      return { name: 'project-detail', params: { id: d.targetId } };
    case 'PROFILO':
      return { name: 'user-profile', params: { id: d.targetId } };
    case 'PROVA':
      return { name: 'user-profile', params: { id: d.author.id } };
    default:
      return null;
  }
}

/**
 * Le azioni sulle segnalazioni chiudono quelle ancora aperte: senza aperte restano solo Ripristina (se nascosto).
 * Nascondi solo se non è già nascosto; Sospendi solo se l'autore è attivo.
 */
export function availableActions(d: ReportDetail) {
  const open = d.reports.some((r) => r.status === 'APERTA');
  return {
    archive: open,
    hide: open && !d.hidden,
    suspend: open && d.author.status === 'ATTIVO',
    restore: d.hidden,
  };
}
