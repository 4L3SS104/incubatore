import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminCountsDto, AdminDashboardDto } from './dto/dashboard.dto.js';

/** Quante righe del log mostra la dashboard. */
export const DASHBOARD_LOG_SIZE = 10;

/** RF-02, dashboard dell'area admin (AD1) e contatori del menu admin. */
@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /** Cose in attesa: account da approvare (solo verificati), segnalazioni aperte, competenze proposte. */
  async counts(): Promise<AdminCountsDto> {
    const [pendingUsers, openReports, pendingSkills] = await Promise.all([
      this.prisma.user.count({ where: { status: 'IN_ATTESA', emailVerifiedAt: { not: null } } }),
      this.prisma.report.count({ where: { status: 'APERTA' } }),
      this.prisma.skill.count({ where: { status: 'PROPOSTA' } }),
    ]);
    return { pendingUsers, openReports, pendingSkills };
  }

  async dashboard(): Promise<AdminDashboardDto> {
    const [counts, rows] = await Promise.all([
      this.counts(),
      this.prisma.adminAuditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: DASHBOARD_LOG_SIZE,
        select: {
          id: true,
          action: true,
          targetType: true,
          targetId: true,
          reason: true,
          details: true,
          createdAt: true,
          admin: { select: { id: true, firstName: true, lastName: true } },
        },
      }),
    ]);
    return { counts, recentLog: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })) };
  }
}
