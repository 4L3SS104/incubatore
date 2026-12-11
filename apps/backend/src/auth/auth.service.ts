import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import type { User } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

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
}
