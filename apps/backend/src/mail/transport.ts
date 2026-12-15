import type SMTPTransport from 'nodemailer/lib/smtp-transport/index.js';
import type { AppConfig } from '../config/env.js';

type SmtpConfig = Pick<AppConfig, 'smtpHost' | 'smtpPort' | 'smtpUser' | 'smtpPassword'>;

/**
 * Opzioni di nodemailer. Senza `SMTP_USER` (Mailpit) niente login; con le credenziali
 * (es. Gmail) la connessione deve essere cifrata, così la password non viaggia in chiaro.
 */
export function smtpOptions(config: SmtpConfig): SMTPTransport.Options {
  // 465 = TLS da subito; le altre porte (587, 1025) partono in chiaro e passano a STARTTLS.
  const secure = config.smtpPort === 465;
  const base = { host: config.smtpHost, port: config.smtpPort, secure };
  if (!config.smtpUser) return base;
  return {
    ...base,
    requireTLS: !secure,
    auth: { user: config.smtpUser, pass: config.smtpPassword },
  };
}
