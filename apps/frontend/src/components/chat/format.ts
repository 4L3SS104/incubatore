import type { ChatMessage } from '@/api/chat';

type Translate = (key: string, params?: Record<string, unknown>) => string;

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function yesterdayOf(now: Date) {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  return d;
}

/** Testo di un messaggio: grigio fisso se eliminato o nascosto dalla moderazione. */
export function messageText(message: ChatMessage, t: Translate): string {
  if (message.status === 'ELIMINATO') return t('chat.deleted');
  if (message.status === 'NASCOSTO') return t('chat.hidden');
  return message.body ?? '';
}

/** Anteprima nella lista delle chat: "Tu: …" per i miei messaggi. */
export function messagePreview(message: ChatMessage, meId: string | undefined, t: Translate): string {
  const text = messageText(message, t);
  return message.status === 'VISIBILE' && message.senderId === meId ? t('chat.you', { text }) : text;
}

/** Ora del messaggio, nell'ora locale. */
export const clockTime = (iso: string) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });

/** Ora nella lista delle chat: oggi l'ora, ieri "ieri", prima il giorno (gg/mm). */
export function timeLabel(iso: string, t: Translate, now: Date = new Date()): string {
  const d = new Date(iso);
  if (sameDay(d, now)) return clockTime(iso);
  if (sameDay(d, yesterdayOf(now))) return t('chat.yesterdayShort');
  return d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit' });
}

/** Messaggi in ordine raggruppati per giorno, con l'etichetta: Oggi, Ieri o la data per esteso. */
export function groupByDay(messages: ChatMessage[], t: Translate, now: Date = new Date()) {
  const groups: { key: string; label: string; messages: ChatMessage[] }[] = [];
  for (const m of messages) {
    const d = new Date(m.createdAt);
    const key = d.toDateString();
    let group = groups[groups.length - 1];
    if (group?.key !== key) {
      const label = sameDay(d, now)
        ? t('chat.today')
        : sameDay(d, yesterdayOf(now))
          ? t('chat.yesterday')
          : d.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
      group = { key, label, messages: [] };
      groups.push(group);
    }
    group.messages.push(m);
  }
  return groups;
}
