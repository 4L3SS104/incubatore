import { describe, expect, it } from 'vitest';
import { NOTIFICATION_TYPES } from '@/api/notifications';
import it_ from '@/i18n/it.json';
import { notificationLink, notificationNote, notificationText } from './format';

const messages = it_ as unknown as Record<string, unknown>;
function lookup(key: string): unknown {
  return key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), messages);
}
const t = (key: string) => (typeof lookup(key) === 'string' ? (lookup(key) as string) : key);

const PROJECT = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
const ME = '0b6c1f43-9d2e-4a8b-b6c1-2f4e8d9a1b3c';
const payload = { projectId: PROJECT, projectTitle: 'Nido', roleId: 'r', roleTitle: 'Frontend', actorName: 'Giulia Bianchi' };

describe('notifiche · testi (RF-15)', () => {
  it.each(NOTIFICATION_TYPES)('%s ha un testo in it.json', (type) => {
    const { key } = notificationText({ type, payload: { ...payload, cause: 'ROLE_FULL', toStatus: 'CONCLUSO' } }, t, ME);
    expect(typeof lookup(key), key).toBe('string');
  });

  it('ogni causa di annullamento ha un testo', () => {
    for (const cause of ['ROLE_FULL', 'ROLE_CLOSED', 'PROJECT_CONCLUDED', 'PROJECT_ABANDONED', 'PROJECT_DELETED']) {
      expect(typeof lookup(`notifications.causes.${cause}`)).toBe('string');
    }
  });

  it('parametri: progetto, ruolo, chi ha agito, causa e stato tradotti', () => {
    expect(notificationText({ type: 'CANDIDATURA_RICEVUTA', payload }, t).params).toMatchObject({
      project: 'Nido',
      role: 'Frontend',
      actor: 'Giulia Bianchi',
    });
    expect(notificationText({ type: 'INVITO_ANNULLATO', payload: { ...payload, cause: 'ROLE_FULL' } }, t).params.cause).toBe(
      'il ruolo è al completo',
    );
    expect(notificationText({ type: 'STATO_PROGETTO_CAMBIATO', payload: { ...payload, toStatus: 'CONCLUSO' } }, t).params.status).toBe(
      'Concluso',
    );
  });

  it('proprietà passata: testo diverso per il nuovo proprietario', () => {
    const p = { ...payload, newOwnerId: ME, newOwnerName: 'Laura Verdi' };
    expect(notificationText({ type: 'PROPRIETA_PASSATA', payload: p }, t, ME).key).toBe('notifications.types.PROPRIETA_PASSATA_ME');
    const other = notificationText({ type: 'PROPRIETA_PASSATA', payload: p }, t, 'altro');
    expect(other).toMatchObject({ key: 'notifications.types.PROPRIETA_PASSATA', params: { owner: 'Laura Verdi' } });
  });

  it('competenza approvata con un altro nome', () => {
    const renamed = notificationText(
      { type: 'COMPETENZA_APPROVATA', payload: { skillName: 'Vue.js', proposedName: 'vuejs', areaName: 'Frontend' } },
      t,
    );
    expect(renamed.key).toBe('notifications.types.COMPETENZA_APPROVATA_RENAMED');
    expect(notificationText({ type: 'COMPETENZA_APPROVATA', payload: { skillName: 'Vue', proposedName: 'vue' } }, t).key).toBe(
      'notifications.types.COMPETENZA_APPROVATA',
    );
  });

  it('nota: motivazione o messaggio', () => {
    expect(notificationNote({ payload: { reason: 'Progetto fermo' } })).toBe('Progetto fermo');
    expect(notificationNote({ payload: { message: 'Grazie!' } })).toBe('Grazie!');
    expect(notificationNote({ payload: {} })).toBeNull();
  });
});

describe('notifiche · link (RF-15)', () => {
  it('candidature e inviti ricevuti aprono la Casella; il resto il progetto', () => {
    expect(notificationLink({ type: 'CANDIDATURA_RICEVUTA', payload })).toEqual({ name: 'inbox', query: { scheda: 'candidature' } });
    expect(notificationLink({ type: 'INVITO_RICEVUTO', payload })).toEqual({ name: 'inbox', query: { scheda: 'inviti' } });
    expect(notificationLink({ type: 'CANDIDATURA_ACCETTATA', payload })).toEqual({ name: 'project-detail', params: { id: PROJECT } });
  });

  it('nuova registrazione: porta gli admin alle approvazioni', () => {
    const n = { type: 'NUOVA_REGISTRAZIONE' as const, payload: { actorId: ME, actorName: 'Giulia Bianchi' } };
    expect(notificationLink(n)).toEqual({ name: 'admin-approvals' });
    expect(notificationText(n, t).params.actor).toBe('Giulia Bianchi');
  });

  it('progetto eliminato: nessun link; competenze: modifica profilo', () => {
    expect(notificationLink({ type: 'PROGETTO_ELIMINATO', payload })).toBeNull();
    expect(notificationLink({ type: 'COMPETENZA_RIFIUTATA', payload: { skillName: 'X' } })).toEqual({ name: 'profile-edit' });
  });
});
