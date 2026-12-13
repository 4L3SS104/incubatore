import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import argon2 from 'argon2';
import { apiError } from '../common/api-error.js';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RegisterDto, RegisterResponseDto } from './dto/register.dto.js';
import type { VerifyEmailResponseDto } from './dto/verify-email.dto.js';
import { createOneTimeToken, hashToken } from './tokens.js';

/** Validità del link di verifica email. */
export const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000;
/** Tempo minimo tra due email di verifica per lo stesso account. */
export const RESEND_COOLDOWN_MS = 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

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
      include: { user: { select: { status: true, emailVerifiedAt: true } } },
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
}

const emailTaken = () => apiError(HttpStatus.CONFLICT, 'EMAIL_ALREADY_REGISTERED', 'Email già registrata');
const tokenUsed = () => apiError(HttpStatus.BAD_REQUEST, 'TOKEN_USED', 'Il link di verifica è già stato usato');
