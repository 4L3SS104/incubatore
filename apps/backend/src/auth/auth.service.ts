import { ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { User } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHmac, randomBytes } from 'node:crypto';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';

const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 giorni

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
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, role: user.role },
      { secret: this.config.jwtAccessSecret, expiresIn: ACCESS_TOKEN_TTL },
    );

    const refreshToken = randomBytes(32).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashRefreshToken(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });

    return { accessToken, refreshToken };
  }

  /**
   * HMAC-SHA256 con `JWT_REFRESH_SECRET`: sempre uguale per lo stesso token,
   * così si ritrova nel DB con `findUnique`; senza il segreto non si ricalcola.
   */
  hashRefreshToken(token: string): string {
    return createHmac('sha256', this.config.jwtRefreshSecret).update(token).digest('hex');
  }
}
