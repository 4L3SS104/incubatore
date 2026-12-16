import { describe, expect, it } from 'vitest';
import type { ChatMessage } from '@/api/chat';
import { i18n } from '@/i18n';
import { groupByDay, messagePreview, timeLabel } from './format';

const t = i18n.global.t;
const ME = 'me';
const NOW = new Date('2026-12-16T15:00:00');

function message(createdAt: string, overrides: Partial<ChatMessage> = {}): ChatMessage {
  return { id: createdAt, conversationId: 'c1', senderId: 'other', body: 'ciao', status: 'VISIBILE', createdAt, ...overrides };
}

describe('chat, testi e date', () => {
  it('anteprima: "Tu:" per i miei, testo grigio per eliminati e nascosti', () => {
    expect(messagePreview(message('2026-12-16T10:00:00'), ME, t)).toBe('ciao');
    expect(messagePreview(message('2026-12-16T10:00:00', { senderId: ME }), ME, t)).toBe('Tu: ciao');
    expect(messagePreview(message('2026-12-16T10:00:00', { status: 'ELIMINATO', body: null }), ME, t)).toBe('Messaggio eliminato');
    expect(messagePreview(message('2026-12-16T10:00:00', { status: 'NASCOSTO', body: null }), ME, t)).toBe('Messaggio nascosto dalla moderazione');
  });

  it('ora nella lista: oggi l’ora, ieri "ieri", prima il giorno', () => {
    expect(timeLabel(new Date('2026-12-16T10:24:00').toISOString(), t, NOW)).toBe('10:24');
    expect(timeLabel(new Date('2026-12-15T23:10:00').toISOString(), t, NOW)).toBe('ieri');
    expect(timeLabel(new Date('2026-12-02T09:00:00').toISOString(), t, NOW)).toBe('02/12');
  });

  it('messaggi raggruppati per giorno: Oggi, Ieri, data', () => {
    const groups = groupByDay(
      [
        message(new Date('2026-12-10T09:00:00').toISOString()),
        message(new Date('2026-12-15T18:40:00').toISOString()),
        message(new Date('2026-12-15T18:42:00').toISOString()),
        message(new Date('2026-12-16T10:21:00').toISOString()),
      ],
      t,
      NOW,
    );
    expect(groups.map((g) => [g.label, g.messages.length])).toEqual([
      ['giovedì 10 dicembre', 1],
      ['Ieri', 2],
      ['Oggi', 1],
    ]);
  });
});
