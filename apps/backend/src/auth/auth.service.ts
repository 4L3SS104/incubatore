import {
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, type User } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHmac, randomBytes } from 'node:crypto';
import { apiError } from '../common/api-error.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { MailService } from '../mail/mail.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { avatarUrl } from '../profile/user-chip.js';
import type { RegisterDto, RegisterResponseDto } from './dto/register.dto.js';
import type { VerifyEmailResponseDto } from './dto/verify-email.dto.js';
import { createOneTimeToken, hashToken } from './tokens.js';

/** Validità del link di verifica email. */
export const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000;
/** Tempo minimo tra due email di verifica per lo stesso account. */
export const RESEND_COOLDOWN_MS = 60 * 1000;
/** Validità del link per reimpostare la password. */
export const RESET_PASSWORD_TTL_MS = 60 * 60 * 1000;
/** Tempo minimo tra due email di reset per lo stesso account. */
export const RESET_COOLDOWN_MS = 60 * 1000;

const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 giorni

/** Utente corrente per il frontend (`GET /auth/me`): mai l'hash della password. */
export type Me = Pick<
  User,
  'id' | 'email' | 'firstName' | 'lastName' | 'role' | 'status' | 'onboardingDoneAt'
> & { avatarUrl: string | null };

/** Coppia di token restituita dopo login e refresh. */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/** Hash di una password che nessuno conosce, con gli stessi parametri di quelli veri. Si calcola una volta sola. */
let fakeHashPromise: Promise<string> | undefined;
const fakeHash = () => (fakeHashPromise ??= argon2.hash(randomBytes(32).toString('base64url')));

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly mail: MailService,
    private readonly notifications: NotificationsService,
  ) {}

  // ─── RF-01 · Registrazione e verifica email (Russo) ───

  /** RF-01: crea l'account `IN_ATTESA` e manda l'email di verifica. */
  async register(dto: RegisterDto): Promise<RegisterResponseDto> {
    const email = dto.email.trim().toLowerCase();
    const domain = email.slice(email.lastIndexOf('@') + 1);

    const allowed = await this.prisma.allowedEmailDomain.findFirst({ where: { domain, active: true } });
    if (!allowed) {
      throw apiError(HttpStatus.BAD_REQUEST, 'EMAIL_DOMAIN_NOT_ALLOWED', "Il dominio dell'email non è ammesso");
    }

    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw emailTaken();
    }

    if (dto.studyPathId) {
      const path = await this.prisma.studyPath.findFirst({ where: { id: dto.studyPathId, active: true } });
      if (!path) throw apiError(HttpStatus.BAD_REQUEST, 'STUDY_PATH_NOT_FOUND', 'Percorso di studio non valido');
    }

    const passwordHash = await argon2.hash(dto.password);
    const { token, hash } = createOneTimeToken();

    try {
      await this.prisma.user.create({
        data: {
          email,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          studyPathId: dto.studyPathId ?? null,
          privacyAcceptedAt: new Date(), // il DTO accetta solo acceptPrivacy = true
          authTokens: {
            create: { type: 'VERIFICA_EMAIL', tokenHash: hash, expiresAt: new Date(Date.now() + VERIFY_EMAIL_TTL_MS) },
          },
        },
      });
    } catch (err) {
      // Due registrazioni con la stessa email nello stesso istante.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw emailTaken();
      throw err;
    }

    await this.sendVerifyEmail(email, dto.firstName, token);
    return { email, status: 'IN_ATTESA' };
  }

  /** RF-01: consuma il token e segna l'email come verificata. */
  async verifyEmail(token: string): Promise<VerifyEmailResponseDto> {
    const record = await this.prisma.authToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { status: true, emailVerifiedAt: true, firstName: true, lastName: true } } },
    });

    if (!record || record.type !== 'VERIFICA_EMAIL') {
      throw apiError(HttpStatus.BAD_REQUEST, 'TOKEN_INVALID', 'Il link di verifica non è valido');
    }
    if (record.usedAt) throw tokenUsed();
    if (record.expiresAt.getTime() <= Date.now()) {
      throw apiError(HttpStatus.BAD_REQUEST, 'TOKEN_EXPIRED', 'Il link di verifica è scaduto');
    }

    const now = new Date();
    const emailVerifiedAt = record.user.emailVerifiedAt ?? now;
    await this.prisma.$transaction(async (tx) => {
      // Condizione su usedAt: se due richieste arrivano insieme, solo una consuma il token.
      const { count } = await tx.authToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: now } });
      if (count === 0) throw tokenUsed();
      await tx.user.update({ where: { id: record.userId }, data: { emailVerifiedAt } });
      // RF-02: da adesso l'account si può approvare, quindi gli admin ricevono la notifica (e non prima).
      if (record.user.status === 'IN_ATTESA' && !record.user.emailVerifiedAt) {
        const admins = await tx.user.findMany({ where: { role: 'ADMIN', status: 'ATTIVO' }, select: { id: true } });
        const actorName = `${record.user.firstName} ${record.user.lastName}`;
        for (const { id } of admins) {
          await this.notifications.notify(
            { recipientId: id, type: 'NUOVA_REGISTRAZIONE', payload: { actorId: record.userId, actorName } },
            tx,
          );
        }
      }
    });

    return { emailVerifiedAt: emailVerifiedAt.toISOString(), status: record.user.status };
  }

  /**
   * RF-01: nuova email di verifica. Il chiamante risponde sempre allo stesso modo,
   * così non si scopre quali email sono registrate.
   */
  async resendVerification(rawEmail: string): Promise<void> {
    const email = rawEmail.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, firstName: true, status: true, emailVerifiedAt: true },
    });
    if (!user || user.emailVerifiedAt || user.status !== 'IN_ATTESA') return;

    const last = await this.prisma.authToken.findFirst({
      where: { userId: user.id, type: 'VERIFICA_EMAIL' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (last && Date.now() - last.createdAt.getTime() < RESEND_COOLDOWN_MS) return;

    const now = new Date();
    const { token, hash } = createOneTimeToken();
    await this.prisma.$transaction([
      // Vale solo l'ultimo link inviato.
      this.prisma.authToken.updateMany({
        where: { userId: user.id, type: 'VERIFICA_EMAIL', usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.authToken.create({
        data: {
          userId: user.id,
          type: 'VERIFICA_EMAIL',
          tokenHash: hash,
          expiresAt: new Date(now.getTime() + VERIFY_EMAIL_TTL_MS),
        },
      }),
    ]);

    await this.sendVerifyEmail(email, user.firstName, token);
  }

  /** Se l'SMTP non risponde l'account resta creato: l'utente può chiedere un nuovo invio. */
  private async sendVerifyEmail(email: string, firstName: string, token: string): Promise<void> {
    try {
      await this.mail.sendVerifyEmail(email, firstName, token);
    } catch (err) {
      this.logger.error(`Invio dell'email di verifica non riuscito: ${(err as Error).message}`);
    }
  }

  // ─── RF-04 · Login, sessioni e password (Testi) ───


  /**
   * Controlla email, password e stato dell'account (RF-04).
   * Gli errori hanno un `code` che il frontend traduce con `it.json`.
   */
  async validateLogin(email: string, password: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Stesso errore per email inesistente e password sbagliata:
    // chi prova non scopre quali email sono registrate.
    // Anche il tempo di risposta deve essere lo stesso: senza utente si confronta con un hash finto.
    const matches = await argon2.verify(user?.passwordHash ?? (await fakeHash()), password);
    if (!user || !matches) {
      throw apiError(HttpStatus.UNAUTHORIZED, 'INVALID_CREDENTIALS', 'Email o password non corrette');
    }

    // Lo stato si rivela solo a chi conosce la password.
    if (user.status === 'RIFIUTATO') {
      throw apiError(HttpStatus.FORBIDDEN, 'ACCOUNT_REJECTED', "L'account è stato rifiutato", user.statusReason);
    }
    if (user.status === 'SOSPESO') {
      throw apiError(HttpStatus.FORBIDDEN, 'ACCOUNT_SUSPENDED', "L'account è sospeso", user.statusReason);
    }
    if (!user.emailVerifiedAt) {
      throw apiError(HttpStatus.FORBIDDEN, 'EMAIL_NOT_VERIFIED', "L'email non è ancora verificata");
    }
    if (user.status === 'IN_ATTESA') {
      throw apiError(HttpStatus.FORBIDDEN, 'ACCOUNT_PENDING', "L'account aspetta l'approvazione dell'admin");
    }

    return user;
  }

  /**
   * Crea l'access token (JWT, 15 min) e un refresh token casuale (7 giorni).
   * Del refresh token il DB conserva solo l'hash (ADR-005).
   */
  async issueTokens(user: Pick<User, 'id' | 'role'>): Promise<AuthTokens> {
    const { tokens } = await this.createTokens(user);
    return tokens;
  }

  /**
   * Scambia un refresh token valido con una coppia nuova (rotazione, ADR-005).
   * Il vecchio token viene revocato e collegato al nuovo con `replacedById`.
   */
  async refresh(refreshToken: string): Promise<AuthTokens> {
    const record = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: this.hashRefreshToken(refreshToken) },
      include: { user: true },
    });
    if (!record) throw this.invalidRefresh();

    // Già ruotato e usato di nuovo: qualcuno ha una copia del token.
    // Revochiamo tutte le sessioni dell'utente, che dovrà rifare il login.
    if (record.replacedById) {
      await this.revokeAllSessions(record.userId);
      throw this.invalidRefresh();
    }

    if (record.revokedAt || record.expiresAt <= new Date() || record.user.status !== 'ATTIVO') {
      throw this.invalidRefresh();
    }

    const { tokens, refreshTokenId } = await this.createTokens(record.user);
    await this.prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date(), replacedById: refreshTokenId },
    });
    return tokens;
  }

  /** Dati dell'utente loggato: il frontend li usa per decidere onboarding, area admin e menu. */
  async getMe(userId: string): Promise<Me> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Serve il login');

    // Copiamo i campi uno per uno: un campo nuovo dello schema non finisce nella risposta per sbaglio.
    const { id, email, firstName, lastName, role, status, onboardingDoneAt } = user;
    return { id, email, firstName, lastName, role, status, onboardingDoneAt, avatarUrl: avatarUrl(user) };
  }

  /**
   * Cambio password da utente loggato (RF-04): serve quella attuale.
   * Chiude tutte le sessioni (chi conosceva la vecchia password resta fuori)
   * e ne apre una nuova solo per il dispositivo da cui si è fatto il cambio.
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Serve il login');

    // 400 e non 401: con un 401 il frontend penserebbe alla sessione scaduta e proverebbe il refresh.
    if (!(await argon2.verify(user.passwordHash, currentPassword))) {
      throw apiError(HttpStatus.BAD_REQUEST, 'CURRENT_PASSWORD_WRONG', 'La password attuale non è corretta');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await argon2.hash(newPassword) },
    });
    await this.revokeAllSessions(user.id);
    return this.issueTokens(user);
  }

  /**
   * Password dimenticata (RF-04): manda il link per sceglierne una nuova.
   * Non lancia mai errori e il controller risponde sempre allo stesso modo,
   * così non si scopre quali email sono registrate.
   * Solo gli account ATTIVI ricevono l'email: per gli altri una password nuova non aprirebbe l'accesso.
   */
  async forgotPassword(rawEmail: string): Promise<void> {
    const email = rawEmail.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, firstName: true, status: true },
    });
    if (!user || user.status !== 'ATTIVO') return;

    // Al massimo un'email al minuto: nessuno può riempire la casella di un altro.
    const last = await this.prisma.authToken.findFirst({
      where: { userId: user.id, type: 'RESET_PASSWORD' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (last && Date.now() - last.createdAt.getTime() < RESET_COOLDOWN_MS) return;

    const now = new Date();
    const { token, hash } = createOneTimeToken();
    await this.prisma.$transaction([
      // Vale solo l'ultimo link inviato.
      this.prisma.authToken.updateMany({
        where: { userId: user.id, type: 'RESET_PASSWORD', usedAt: null },
        data: { usedAt: now },
      }),
      this.prisma.authToken.create({
        data: {
          userId: user.id,
          type: 'RESET_PASSWORD',
          tokenHash: hash,
          expiresAt: new Date(now.getTime() + RESET_PASSWORD_TTL_MS),
        },
      }),
    ]);

    // Senza `await`: l'invio dura molto più del resto, e il tempo di risposta direbbe se l'email è registrata.
    void this.mail.sendResetPassword(email, user.firstName, token).catch((err: Error) => {
      this.logger.error(`Invio dell'email di reset non riuscito: ${err.message}`);
    });
  }

  /**
   * Reimposta la password con il token del link (RF-04).
   * Consuma il token, salva il nuovo hash e chiude tutte le sessioni:
   * chi conosceva la vecchia password resta fuori.
   */
  async resetPassword(token: string, newPassword: string, acceptPrivacy = false): Promise<void> {
    const record = await this.prisma.authToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { user: { select: { privacyAcceptedAt: true } } },
    });

    if (!record || record.type !== 'RESET_PASSWORD') {
      throw apiError(HttpStatus.BAD_REQUEST, 'TOKEN_INVALID', 'Il link per reimpostare la password non è valido');
    }
    if (record.usedAt) throw resetTokenUsed();
    if (record.expiresAt.getTime() <= Date.now()) {
      throw apiError(HttpStatus.BAD_REQUEST, 'TOKEN_EXPIRED', 'Il link per reimpostare la password è scaduto');
    }

    // RN-05: chi ha l'account creato da un admin non è passato dalla registrazione, quindi accetta qui.
    if (!record.user.privacyAcceptedAt && !acceptPrivacy) {
      throw apiError(HttpStatus.BAD_REQUEST, 'PRIVACY_NOT_ACCEPTED', "Serve accettare l'informativa sulla privacy");
    }

    const passwordHash = await argon2.hash(newPassword);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      // Condizione su usedAt: se due richieste arrivano insieme, solo una consuma il token.
      const { count } = await tx.authToken.updateMany({ where: { id: record.id, usedAt: null }, data: { usedAt: now } });
      if (count === 0) throw resetTokenUsed();
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash, privacyAcceptedAt: record.user.privacyAcceptedAt ?? now } });
      await tx.refreshToken.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: now } });
    });
  }

  /**
   * Chiude la sessione corrente: revoca solo questo refresh token, senza sostituto.
   * Non lancia mai errori: anche con un token sconosciuto, già revocato o assente
   * l'utente deve risultare uscito.
   */
  async logout(refreshToken: string | undefined): Promise<void> {
    if (!refreshToken) return;
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.hashRefreshToken(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Revoca tutti i refresh token ancora attivi dell'utente (tutte le sessioni). */
  private async revokeAllSessions(userId: string) {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Un solo errore per ogni refresh rifiutato: il frontend in ogni caso rimanda al login. */
  private invalidRefresh() {
    return apiError(HttpStatus.UNAUTHORIZED, 'REFRESH_TOKEN_INVALID', 'Sessione scaduta: rifai il login');
  }

  /** Crea i due token e restituisce anche l'id del refresh token salvato (serve alla rotazione). */
  private async createTokens(user: Pick<User, 'id' | 'role'>) {
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, role: user.role },
      { secret: this.config.jwtAccessSecret, expiresIn: ACCESS_TOKEN_TTL },
    );

    const refreshToken = randomBytes(32).toString('base64url');
    const saved = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashRefreshToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });

    return { tokens: { accessToken, refreshToken }, refreshTokenId: saved.id };
  }

  /**
   * HMAC-SHA256 con `JWT_REFRESH_SECRET`: sempre uguale per lo stesso token,
   * così si ritrova nel DB con `findUnique`; senza il segreto non si ricalcola.
   */
  hashRefreshToken(token: string): string {
    return createHmac('sha256', this.config.jwtRefreshSecret).update(token).digest('hex');
  }
}


const emailTaken = () => apiError(HttpStatus.CONFLICT, 'EMAIL_ALREADY_REGISTERED', 'Email già registrata');
const tokenUsed = () => apiError(HttpStatus.BAD_REQUEST, 'TOKEN_USED', 'Il link di verifica è già stato usato');
const resetTokenUsed = () =>
  apiError(HttpStatus.BAD_REQUEST, 'TOKEN_USED', 'Il link per reimpostare la password è già stato usato');
