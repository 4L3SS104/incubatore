import { Injectable, Logger } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { loadConfig } from '../config/env.js';
import {
  accountApprovedTemplate,
  accountRejectedTemplate,
  type MailContent,
  resetPasswordTemplate,
  verifyEmailTemplate,
} from './templates.js';

/** Invio delle email via SMTP (in sviluppo e in demo: Mailpit, http://localhost:8025). */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly config = loadConfig();
  private readonly transporter: Transporter = createTransport({
    host: this.config.smtpHost,
    port: this.config.smtpPort,
    secure: false,
  });

  /** Link assoluto verso una pagina del frontend. */
  link(path: string, query: Record<string, string> = {}): string {
    const url = new URL(path, `${this.config.appUrl}/`);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    return url.toString();
  }

  sendVerifyEmail(to: string, firstName: string, token: string): Promise<void> {
    const link = this.link('verifica-email', { token });
    return this.send(to, verifyEmailTemplate(firstName, link));
  }

  sendResetPassword(to: string, firstName: string, token: string): Promise<void> {
    const link = this.link('reimposta-password', { token });
    return this.send(to, resetPasswordTemplate(firstName, link));
  }

  /** RF-02: esito dell'approvazione (l'utente non può ancora entrare, quindi l'email è l'unico avviso). */
  sendAccountApproved(to: string, firstName: string): Promise<void> {
    return this.send(to, accountApprovedTemplate(firstName, this.link('accedi')));
  }

  sendAccountRejected(to: string, firstName: string, reason?: string | null): Promise<void> {
    return this.send(to, accountRejectedTemplate(firstName, reason));
  }

  private async send(to: string, content: MailContent): Promise<void> {
    await this.transporter.sendMail({ from: this.config.mailFrom, to, ...content });
    this.logger.log(`Email "${content.subject}" inviata`);
  }
}
