import { describe, expect, it } from 'vitest';
import { loadConfig } from '../config/env.js';
import { smtpOptions } from './transport.js';

describe('smtpOptions', () => {
  it('Mailpit: variabili vuote, nessun login', () => {
    const config = loadConfig({
      SMTP_HOST: 'mailpit',
      SMTP_PORT: '1025',
      SMTP_USER: '',
      SMTP_PASSWORD: '',
    });

    expect(smtpOptions(config)).toEqual({ host: 'mailpit', port: 1025, secure: false });
  });

  it('Gmail su 587: login e STARTTLS obbligatorio', () => {
    const config = loadConfig({
      SMTP_HOST: 'smtp.gmail.com',
      SMTP_PORT: '587',
      SMTP_USER: 'nido@example.com',
      SMTP_PASSWORD: 'segreta',
    });

    expect(smtpOptions(config)).toEqual({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      requireTLS: true,
      auth: { user: 'nido@example.com', pass: 'segreta' },
    });
  });

  it('porta 465: TLS dalla connessione', () => {
    const config = loadConfig({ SMTP_PORT: '465', SMTP_USER: 'nido@example.com', SMTP_PASSWORD: 'x' });

    expect(smtpOptions(config)).toMatchObject({ secure: true, requireTLS: false });
  });
});
