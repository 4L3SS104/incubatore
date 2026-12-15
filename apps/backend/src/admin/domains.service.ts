import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditLogService } from '../audit/audit-log.service.js';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { DomainDto } from './dto/management.dto.js';

/** Dominio valido: parti di lettere, cifre e trattini, separate da punti, con un'estensione di almeno 2 lettere. */
const DOMAIN_PATTERN = /^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function isValidDomain(domain: string): boolean {
  return DOMAIN_PATTERN.test(domain);
}

/**
 * RF-03, domini email ammessi alla registrazione (AD4). Si aggiungono e si attivano o disattivano,
 * mai cancellati. Un dominio disattivato blocca solo le nuove registrazioni: chi è già dentro resta.
 */
@Injectable()
export class DomainsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
  ) {}

  async list(): Promise<DomainDto[]> {
    const domains = await this.prisma.allowedEmailDomain.findMany({ orderBy: { domain: 'asc' } });
    const counts = await Promise.all(
      domains.map((d) => this.prisma.user.count({ where: { email: { endsWith: `@${d.domain}`, mode: 'insensitive' } } })),
    );
    return domains.map((d, i) => ({
      id: d.id,
      domain: d.domain,
      active: d.active,
      users: counts[i],
      createdAt: d.createdAt.toISOString(),
    }));
  }

  async create(adminId: string, domain: string): Promise<DomainDto> {
    if (!isValidDomain(domain)) {
      throw apiError(HttpStatus.BAD_REQUEST, 'DOMAIN_INVALID', 'Dominio non valido (es. studenti.itsincom.it)');
    }
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.allowedEmailDomain.create({ data: { domain } });
        await this.audit.record(
          {
            adminId,
            action: 'DOMINIO_MODIFICATO',
            targetType: 'domain',
            targetId: created.id,
            details: { name: domain, change: 'AGGIUNTO' },
          },
          tx,
        );
        return { id: created.id, domain, active: created.active, users: 0, createdAt: created.createdAt.toISOString() };
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw apiError(HttpStatus.CONFLICT, 'DOMAIN_EXISTS', 'Il dominio è già nella lista');
      }
      throw err;
    }
  }

  async setActive(adminId: string, id: string, active: boolean): Promise<DomainDto> {
    return this.prisma.$transaction(async (tx) => {
      const found = await tx.allowedEmailDomain.findUnique({ where: { id } });
      if (!found) throw apiError(HttpStatus.NOT_FOUND, 'DOMAIN_NOT_FOUND', 'Dominio non trovato');
      const users = await tx.user.count({ where: { email: { endsWith: `@${found.domain}`, mode: 'insensitive' } } });
      if (found.active === active) {
        return { id, domain: found.domain, active, users, createdAt: found.createdAt.toISOString() };
      }
      await tx.allowedEmailDomain.update({ where: { id }, data: { active } });
      await this.audit.record(
        {
          adminId,
          action: 'DOMINIO_MODIFICATO',
          targetType: 'domain',
          targetId: id,
          details: { name: found.domain, change: active ? 'ATTIVATO' : 'DISATTIVATO' },
        },
        tx,
      );
      return { id, domain: found.domain, active, users, createdAt: found.createdAt.toISOString() };
    });
  }
}
