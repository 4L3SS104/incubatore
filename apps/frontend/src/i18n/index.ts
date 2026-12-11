import { createI18n } from 'vue-i18n';
import it from './it.json';

export type MessageSchema = typeof it;

// Tutti i testi visibili stanno in it.json, separati dal codice.
export const i18n = createI18n<[MessageSchema], 'it'>({
  legacy: false,
  locale: 'it',
  fallbackLocale: 'it',
  messages: { it },
});
