import { HttpStatus, Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { apiError } from '../common/api-error.js';
import { APP_CONFIG, type AppConfig } from '../config/env.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuthUser } from './decorators/current-user.decorator.js';
import { IS_PUBLIC_KEY } from './decorators/public.decorator.js';

/**
 * Guard globale: ogni rotta richiede un access token valido, salvo quelle con `@Public()`.
 * Controlla anche nel DB che l'utente sia ancora ATTIVO, così una sospensione vale subito.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // @Public() può stare sul metodo o su tutto il controller.
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const token = this.readBearerToken(request);
    if (!token) throw this.unauthenticated();

    let userId: string;
    try {
      // Controlla firma e scadenza: se uno dei due non va, lancia un errore.
      const payload = await this.jwt.verifyAsync<{ sub: string }>(token, { secret: this.config.jwtAccessSecret });
      userId = payload.sub;
    } catch {
      throw this.unauthenticated();
    }

    // Stato e ruolo si leggono dal DB, non dal token: valgono subito anche se cambiano dopo il login.
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status !== 'ATTIVO') throw this.unauthenticated();

    request.user = { id: user.id, email: user.email, role: user.role };
    return true;
  }

  /** Legge il token dall'header `Authorization: Bearer <token>`. */
  private readBearerToken(request: Request): string | undefined {
    const [type, token] = request.headers.authorization?.split(' ') ?? [];
    return type === 'Bearer' ? token : undefined;
  }

  private unauthenticated() {
    return apiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Serve il login');
  }
}
