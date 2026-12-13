import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { AuditLogService } from './audit-log.service.js';

describe('AuditLogService', () => {
  const entry = { adminId: 'a1', action: 'CATALOGO_MODIFICATO' as const, targetType: 'skill', targetId: 's1' };

  it("salva la riga nel log, con motivo vuoto se non c'è", async () => {
    const prisma = { adminAuditLog: { create: vi.fn() } };
    await new AuditLogService(prisma as unknown as PrismaService).record({ ...entry, details: { active: false } });
    expect(prisma.adminAuditLog.create).toHaveBeenCalledWith({
      data: { ...entry, reason: null, details: { active: false } },
    });
  });

  it('usa il client della transazione se viene passato', async () => {
    const prisma = { adminAuditLog: { create: vi.fn() } };
    const tx = { adminAuditLog: { create: vi.fn() } };
    await new AuditLogService(prisma as unknown as PrismaService).record(entry, tx as never);
    expect(tx.adminAuditLog.create).toHaveBeenCalled();
    expect(prisma.adminAuditLog.create).not.toHaveBeenCalled();
  });
});
