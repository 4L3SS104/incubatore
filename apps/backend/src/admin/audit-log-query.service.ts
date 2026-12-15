import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AuditLogPageDto, AuditLogQueryDto } from './dto/management.dto.js';
import { DEFAULT_PAGE_SIZE } from './users.service.js';

export const auditLogSelect = {
  id: true,
  action: true,
  targetType: true,
  targetId: true,
  reason: true,
  details: true,
  createdAt: true,
  admin: { select: { id: true, firstName: true, lastName: true } },
} satisfies Prisma.AdminAuditLogSelect;

/** RF-03, log admin in sola lettura (AD7): filtri per admin, azione e periodo; dal più recente. */
@Injectable()
export class AuditLogQueryService {
  constructor(private readonly prisma: PrismaService) {}

  async list(query: AuditLogQueryDto): Promise<AuditLogPageDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = auditLogWhere(query);
    const [rows, total] = await Promise.all([
      this.prisma.adminAuditLog.findMany({
        where,
        select: auditLogSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.adminAuditLog.count({ where }),
    ]);
    return { items: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })), total, page, pageSize };
  }
}

export function auditLogWhere(query: Pick<AuditLogQueryDto, 'adminId' | 'action' | 'from' | 'to'>): Prisma.AdminAuditLogWhereInput {
  const createdAt: Prisma.DateTimeFilter = {};
  if (query.from) createdAt.gte = new Date(query.from);
  if (query.to) createdAt.lte = new Date(query.to);
  return {
    ...(query.adminId ? { adminId: query.adminId } : {}),
    ...(query.action ? { action: query.action } : {}),
    ...(query.from || query.to ? { createdAt } : {}),
  };
}
