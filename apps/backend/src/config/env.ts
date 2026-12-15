/** Chiave per iniettare la configurazione nei servizi: `@Inject(APP_CONFIG) config: AppConfig`. */
export const APP_CONFIG = Symbol('APP_CONFIG');

/** Variabili d'ambiente lette all'avvio. I valori di esempio sono in `.env.example`. */
export interface AppConfig {
  port: number;
  corsOrigin: string;
  /** Quanti proxy ci sono davanti al backend: 1 = solo nginx, 2 = anche un tunnel o un reverse proxy. */
  trustProxyHops: number;
  uploadDir: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  smtpHost: string;
  smtpPort: number;
  /** Credenziali SMTP: assenti con Mailpit, obbligatorie con un provider reale (es. Gmail). */
  smtpUser?: string;
  smtpPassword?: string;
  mailFrom: string;
  /** Indirizzo pubblico del frontend, usato nei link delle email. */
  appUrl: string;
}

/** Un valore sbagliato ferma l'avvio: altrimenti l'IP dei client sarebbe errato senza che nessuno se ne accorga. */
function parseHops(value?: string): number {
  if (!value) return 1;
  if (!/^\d+$/.test(value)) throw new Error('TRUST_PROXY_HOPS deve essere un numero intero (0, 1, 2…)');
  return Number(value);
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: Number(env.PORT ?? 3000),
    corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173',
    trustProxyHops: parseHops(env.TRUST_PROXY_HOPS),
    uploadDir: env.UPLOAD_DIR ?? './uploads',
    jwtAccessSecret: env.JWT_ACCESS_SECRET ?? 'dev-access-secret',
    jwtRefreshSecret: env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret',
    smtpHost: env.SMTP_HOST ?? 'localhost',
    smtpPort: Number(env.SMTP_PORT ?? 1025),
    smtpUser: env.SMTP_USER || undefined,
    smtpPassword: env.SMTP_PASSWORD || undefined,
    mailFrom: env.MAIL_FROM ?? 'Nido <no-reply@itsincom.it>',
    appUrl: (env.APP_URL ?? 'http://localhost:5173').replace(/\/+$/, ''),
  };
}
