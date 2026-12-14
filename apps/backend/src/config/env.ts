/** Chiave per iniettare la configurazione nei servizi: `@Inject(APP_CONFIG) config: AppConfig`. */
export const APP_CONFIG = Symbol('APP_CONFIG');

/** Variabili d'ambiente lette all'avvio. I valori di esempio sono in `.env.example`. */
export interface AppConfig {
  port: number;
  corsOrigin: string;
  uploadDir: string;
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  smtpHost: string;
  smtpPort: number;
  mailFrom: string;
  /** Indirizzo pubblico del frontend, usato nei link delle email. */
  appUrl: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    port: Number(env.PORT ?? 3000),
    corsOrigin: env.CORS_ORIGIN ?? 'http://localhost:5173',
    uploadDir: env.UPLOAD_DIR ?? './uploads',
    jwtAccessSecret: env.JWT_ACCESS_SECRET ?? 'dev-access-secret',
    jwtRefreshSecret: env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret',
    smtpHost: env.SMTP_HOST ?? 'localhost',
    smtpPort: Number(env.SMTP_PORT ?? 1025),
    mailFrom: env.MAIL_FROM ?? 'Nido <no-reply@itsincom.it>',
    appUrl: (env.APP_URL ?? 'http://localhost:5173').replace(/\/+$/, ''),
  };
}
