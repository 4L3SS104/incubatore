import { BadRequestException, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHmac, randomBytes } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 giorni

/** Utente corrente per il frontend (`GET /auth/me`): mai l'hash della password. */
export type Me = Pick<
  User,
  'id' | 'email' | 'firstName' | 'lastName' | 'role' | 'status' | 'onboardingDoneAt'
>;

/** Coppia di token restituita dopo login e refresh. */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /**
   * Controlla email, password e stato dell'account (RF-04).
   * Gli errori hanno un `code` che il frontend traduce con `it.json`.
   */
  async validateLogin(email: string, password: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { email } });

    // Stesso errore per email inesistente e password sbagliata:
    // chi prova non scopre quali email sono registrate.
    if (!user || !(await argon2.verify(user.passwordHash, password))) {
      throw new UnauthorizedException({ code: 'CREDENZIALI_ERRATE' });
    }

    // Lo stato si rivela solo a chi conosce la password.
    if (user.status === 'RIFIUTATO') {
      throw new ForbiddenException({ code: 'ACCOUNT_RIFIUTATO', reason: user.statusReason });
    }
    if (user.status === 'SOSPESO') {
      throw new ForbiddenException({ code: 'ACCOUNT_SOSPESO', reason: user.statusReason });
    }
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException({ code: 'EMAIL_NON_VERIFICATA' });
    }
    if (user.status === 'IN_ATTESA') {
      throw new ForbiddenException({ code: 'ACCOUNT_IN_ATTESA' });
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
    if (!user) throw new UnauthorizedException({ code: 'NON_AUTENTICATO' });

    // Copiamo i campi uno per uno: un campo nuovo dello schema non finisce nella risposta per sbaglio.
    const { id, email, firstName, lastName, role, status, onboardingDoneAt } = user;
    return { id, email, firstName, lastName, role, status, onboardingDoneAt };
  }

  /**
   * Cambio password da utente loggato (RF-04): serve quella attuale.
   * Chiude tutte le sessioni (chi conosceva la vecchia password resta fuori)
   * e ne apre una nuova solo per il dispositivo da cui si è fatto il cambio.
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException({ code: 'NON_AUTENTICATO' });

    // 400 e non 401: con un 401 il frontend penserebbe alla sessione scaduta e proverebbe il refresh.
    if (!(await argon2.verify(user.passwordHash, currentPassword))) {
      throw new BadRequestException({ code: 'PASSWORD_ATTUALE_ERRATA' });
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await argon2.hash(newPassword) },
    });
    await this.revokeAllSessions(user.id);
    return this.issueTokens(user);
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
    return new UnauthorizedException({ code: 'REFRESH_NON_VALIDO' });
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
