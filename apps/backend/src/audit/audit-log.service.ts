import { Injectable } from '@nestjs/common';
import type { AdminAction, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AuditEntry {
  adminId: string;
  action: AdminAction;
  /** Tipo dell'oggetto toccato: "user", "skill", "skill_area", "study_path", "report", "domain"… */
  targetType: string;
  targetId: string;
  reason?: string | null;
  details?: Prisma.InputJsonValue;
}

/**
 * Registro delle azioni dell'admin (`admin_audit_logs`): ogni azione dell'admin passa da qui.
 * Si può passare il client di una transazione, così il log si salva solo se l'azione riesce.
 */
@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  async record(entry: AuditEntry, tx: Prisma.TransactionClient = this.prisma): Promise<void> {
    await tx.adminAuditLog.create({
      data: {
        adminId: entry.adminId,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        reason: entry.reason ?? null,
        details: entry.details,
      },
    });
  }
}
