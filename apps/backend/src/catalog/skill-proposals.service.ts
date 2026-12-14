import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditLogService } from '../audit/audit-log.service.js';
import { apiError } from '../common/api-error.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { adminSkillSelect, ensureAreaUsable, ensureNameFree, skillNotFound } from './catalog-admin.service.js';
import type { AdminSkillDto } from './dto/admin-catalog.dto.js';
import type { ApproveSkillDto, ProposeSkillDto } from './dto/skill-proposal.dto.js';

type SkillTable = Parameters<typeof ensureNameFree>[0];

/**
 * RF-05, competenze proposte dagli utenti:
 * proposta (stato PROPOSTA) → l'admin approva, anche cambiando nome o area, oppure rifiuta.
 * Chi l'ha proposta riceve la notifica; ogni decisione va nel log admin.
 */
@Injectable()
export class SkillProposalsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Un utente propone una competenza che non trova nel catalogo. */
  async propose(userId: string, dto: ProposeSkillDto): Promise<AdminSkillDto> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        await ensureAreaUsable(tx, dto.areaId);

        const existing = await tx.skill.findFirst({
          where: { name: { equals: dto.name, mode: 'insensitive' } },
          select: { id: true, status: true },
        });
        if (existing?.status === 'APPROVATA') {
          throw apiError(HttpStatus.CONFLICT, 'SKILL_ALREADY_EXISTS', 'Questa competenza è già nel catalogo');
        }
        if (existing?.status === 'PROPOSTA') throw alreadyProposed();

        const proposal = { name: dto.name, areaId: dto.areaId, status: 'PROPOSTA' as const, proposedById: userId };
        if (existing) {
          // Era stata rifiutata: torna in attesa con i dati della nuova proposta (il nome è unico).
          return tx.skill.update({
            where: { id: existing.id },
            data: { ...proposal, active: true, reviewedAt: null },
            select: adminSkillSelect,
          });
        }
        return tx.skill.create({ data: proposal, select: adminSkillSelect });
      });
    } catch (err) {
      // Due proposte uguali nello stesso istante.
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw alreadyProposed();
      throw err;
    }
  }

  /** Proposte in attesa, dalla più vecchia. */
  listPending(): Promise<AdminSkillDto[]> {
    return this.prisma.skill.findMany({
      where: { status: 'PROPOSTA' },
      select: adminSkillSelect,
      orderBy: { createdAt: 'asc' },
    });
  }

  /** Per il contatore in dashboard e nel menu admin. */
  async countPending(): Promise<{ count: number }> {
    return { count: await this.prisma.skill.count({ where: { status: 'PROPOSTA' } }) };
  }

  /**
   * Approva una proposta, eventualmente con nome o area corretti.
   * Si può approvare anche una competenza rifiutata prima (l'admin ha cambiato idea).
   */
  async approve(adminId: string, id: string, dto: ApproveSkillDto): Promise<AdminSkillDto> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const skill = await tx.skill.findUnique({ where: { id }, select: adminSkillSelect });
        if (!skill) throw skillNotFound();
        if (skill.status === 'APPROVATA') throw notPending();

        const name = dto.name ?? skill.name;
        const areaId = dto.areaId ?? skill.area.id;
        if (dto.areaId) await ensureAreaUsable(tx, areaId);
        if (name !== skill.name) await ensureNameFree(tx.skill as unknown as SkillTable, name, id);

        const approved = await tx.skill.update({
          where: { id },
          data: { name, areaId, status: 'APPROVATA', active: true, reviewedAt: new Date() },
          select: adminSkillSelect,
        });

        await this.audit.record(
          {
            adminId,
            action: 'COMPETENZA_APPROVATA',
            targetType: 'skill',
            targetId: id,
            details: { proposedName: skill.name, name, proposedAreaId: skill.area.id, areaId },
          },
          tx,
        );
        if (skill.proposedBy) {
          await this.notifications.notify(
            {
              recipientId: skill.proposedBy.id,
              type: 'COMPETENZA_APPROVATA',
              payload: { skillId: id, skillName: name, proposedName: skill.name, areaName: approved.area.name },
            },
            tx,
          );
        }
        return approved;
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw apiError(HttpStatus.CONFLICT, 'NAME_ALREADY_EXISTS', 'Esiste già una voce con questo nome');
      }
      throw err;
    }
  }

  /** Rifiuta una proposta; il motivo è facoltativo e arriva a chi l'ha proposta. */
  async reject(adminId: string, id: string, reason?: string): Promise<AdminSkillDto> {
    return this.prisma.$transaction(async (tx) => {
      const skill = await tx.skill.findUnique({ where: { id }, select: adminSkillSelect });
      if (!skill) throw skillNotFound();
      if (skill.status !== 'PROPOSTA') throw notPending();

      const rejected = await tx.skill.update({
        where: { id },
        data: { status: 'RIFIUTATA', reviewedAt: new Date() },
        select: adminSkillSelect,
      });

      await this.audit.record(
        { adminId, action: 'COMPETENZA_RIFIUTATA', targetType: 'skill', targetId: id, reason: reason ?? null },
        tx,
      );
      if (skill.proposedBy) {
        await this.notifications.notify(
          {
            recipientId: skill.proposedBy.id,
            type: 'COMPETENZA_RIFIUTATA',
            payload: { skillId: id, skillName: skill.name, ...(reason ? { reason } : {}) },
          },
          tx,
        );
      }
      return rejected;
    });
  }
}

const alreadyProposed = () =>
  apiError(HttpStatus.CONFLICT, 'SKILL_ALREADY_PROPOSED', 'Questa competenza è già stata proposta ed è in attesa');
const notPending = () =>
  apiError(HttpStatus.CONFLICT, 'SKILL_NOT_PENDING', 'La competenza non è in attesa di approvazione');
