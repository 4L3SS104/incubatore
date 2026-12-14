import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { DASHBOARD_LOG_SIZE, DashboardService } from './dashboard.service.js';

describe('DashboardService (RF-02)', () => {
  const prisma = {
    user: { count: vi.fn().mockResolvedValue(2) },
    report: { count: vi.fn().mockResolvedValue(1) },
    skill: { count: vi.fn().mockResolvedValue(3) },
    adminAuditLog: {
      findMany: vi.fn().mockResolvedValue([
        {
          id: 'l1',
          action: 'ACCOUNT_APPROVATO',
          targetType: 'user',
          targetId: 'u1',
          reason: null,
          details: { email: 'giulia@studenti.itsincom.it', name: 'Giulia Rossi' },
          createdAt: new Date('2026-12-14T10:00:00Z'),
          admin: { id: 'a1', firstName: 'Segreteria', lastName: 'Nido' },
        },
      ]),
    },
  };
  const service = new DashboardService(prisma as unknown as PrismaService);

  it('conta solo gli account verificati in attesa, le segnalazioni aperte e le competenze proposte', async () => {
    await expect(service.counts()).resolves.toEqual({ pendingUsers: 2, openReports: 1, pendingSkills: 3 });
    expect(prisma.user.count).toHaveBeenCalledWith({ where: { status: 'IN_ATTESA', emailVerifiedAt: { not: null } } });
    expect(prisma.report.count).toHaveBeenCalledWith({ where: { status: 'APERTA' } });
    expect(prisma.skill.count).toHaveBeenCalledWith({ where: { status: 'PROPOSTA' } });
  });

  it('ultime 10 righe del log, dalla più recente, con date in ISO', async () => {
    const { recentLog } = await service.dashboard();
    expect(prisma.adminAuditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: { createdAt: 'desc' }, take: DASHBOARD_LOG_SIZE }),
    );
    expect(DASHBOARD_LOG_SIZE).toBe(10);
    expect(recentLog[0].createdAt).toBe('2026-12-14T10:00:00.000Z');
  });
});
