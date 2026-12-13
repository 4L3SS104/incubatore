import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditLogService } from '../audit/audit-log.service.js';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AdminListSkillsQueryDto,
  AdminSkillDto,
  CatalogEntryDto,
  CreateSkillDto,
  UpdateCatalogEntryDto,
  UpdateSkillDto,
} from './dto/admin-catalog.dto.js';

/** Percorsi di studio e aree hanno la stessa forma: nome + attivo. */
export type EntryKind = 'study_path' | 'skill_area';

const entrySelect = { id: true, name: true, active: true } as const;

export const adminSkillSelect = {
  id: true,
  name: true,
  status: true,
  active: true,
  createdAt: true,
  reviewedAt: true,
  area: { select: { id: true, name: true } },
  proposedBy: { select: { id: true, firstName: true, lastName: true } },
} as const;

/** Le operazioni comuni di `studyPath` e `skillArea`, viste come un'unica tabella. */
interface EntryTable {
  findMany(args: object): Promise<CatalogEntryDto[]>;
  findUnique(args: object): Promise<CatalogEntryDto | null>;
  findFirst(args: object): Promise<{ id: string } | null>;
  create(args: object): Promise<CatalogEntryDto>;
  update(args: object): Promise<CatalogEntryDto>;
}

const NOT_FOUND: Record<EntryKind, [string, string]> = {
  study_path: ['STUDY_PATH_NOT_FOUND', 'Percorso di studio non trovato'],
  skill_area: ['SKILL_AREA_NOT_FOUND', 'Area non trovata'],
};

/**
 * RF-05, parte admin: aggiungere, modificare, disattivare e riattivare le voci del catalogo.
 * Non c'è nessuna cancellazione: si usa sempre il flag `active`.
 * Ogni modifica va nel log admin (`CATALOGO_MODIFICATO`) nella stessa transazione.
 */
@Injectable()
export class CatalogAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
  ) {}

  // ─── Percorsi di studio e aree ───

  listEntries(kind: EntryKind): Promise<CatalogEntryDto[]> {
    return table(this.prisma, kind).findMany({ select: entrySelect, orderBy: { name: 'asc' } });
  }

  createEntry(adminId: string, kind: EntryKind, name: string): Promise<CatalogEntryDto> {
    return this.transaction(async (tx) => {
      await ensureNameFree(table(tx, kind), name);
      const created = await table(tx, kind).create({ data: { name }, select: entrySelect });
      await this.logChange(tx, adminId, kind, created.id, { operation: 'create', after: entrySnapshot(created) });
      return created;
    });
  }

  updateEntry(adminId: string, kind: EntryKind, id: string, dto: UpdateCatalogEntryDto): Promise<CatalogEntryDto> {
    return this.transaction(async (tx) => {
      const before = await table(tx, kind).findUnique({ where: { id }, select: entrySelect });
      if (!before) throw apiError(HttpStatus.NOT_FOUND, ...NOT_FOUND[kind]);

      const data = changes(before, dto);
      if (!data) return before;
      if (data.name) await ensureNameFree(table(tx, kind), data.name, id);

      const after = await table(tx, kind).update({ where: { id }, data, select: entrySelect });
      await this.logChange(tx, adminId, kind, id, {
        operation: 'update',
        before: entrySnapshot(before),
        after: entrySnapshot(after),
      });
      return after;
    });
  }

  // ─── Competenze ───

  listSkills(query: AdminListSkillsQueryDto = {}): Promise<AdminSkillDto[]> {
    return this.prisma.skill.findMany({
      where: {
        ...(query.areaId ? { areaId: query.areaId } : {}),
        ...(query.status ? { status: query.status } : {}),
        ...(query.active !== undefined ? { active: query.active } : {}),
        ...(query.q ? { name: { contains: query.q, mode: 'insensitive' as const } } : {}),
      },
      select: adminSkillSelect,
      orderBy: { name: 'asc' },
    });
  }

  /** L'admin aggiunge una competenza direttamente: è già approvata. */
  createSkill(adminId: string, dto: CreateSkillDto): Promise<AdminSkillDto> {
    return this.transaction(async (tx) => {
      await ensureAreaUsable(tx, dto.areaId);
      await ensureNameFree(tx.skill as unknown as EntryTable, dto.name);
      const created = await tx.skill.create({
        data: { name: dto.name, areaId: dto.areaId, status: 'APPROVATA', reviewedAt: new Date() },
        select: adminSkillSelect,
      });
      await this.logChange(tx, adminId, 'skill', created.id, { operation: 'create', after: skillSnapshot(created) });
      return created;
    });
  }

  updateSkill(adminId: string, id: string, dto: UpdateSkillDto): Promise<AdminSkillDto> {
    return this.transaction(async (tx) => {
      const before = await tx.skill.findUnique({ where: { id }, select: adminSkillSelect });
      if (!before) throw skillNotFound();
      if (before.status !== 'APPROVATA') {
        throw apiError(
          HttpStatus.CONFLICT,
          'SKILL_NOT_APPROVED',
          'Una competenza proposta si approva o si rifiuta, non si modifica',
        );
      }

      const data = changes({ name: before.name, active: before.active, areaId: before.area.id }, dto);
      if (!data) return before;
      if (data.areaId) await ensureAreaUsable(tx, data.areaId);
      if (data.name) await ensureNameFree(tx.skill as unknown as EntryTable, data.name, id);

      const after = await tx.skill.update({ where: { id }, data, select: adminSkillSelect });
      await this.logChange(tx, adminId, 'skill', id, {
        operation: 'update',
        before: skillSnapshot(before),
        after: skillSnapshot(after),
      });
      return after;
    });
  }

  // ─── Utilità ───

  private logChange(
    tx: Prisma.TransactionClient,
    adminId: string,
    targetType: EntryKind | 'skill',
    targetId: string,
    details: Prisma.InputJsonObject,
  ): Promise<void> {
    return this.audit.record({ adminId, action: 'CATALOGO_MODIFICATO', targetType, targetId, details }, tx);
  }

  /** Transazione; un nome doppio arrivato nello stesso istante (vincolo unique) diventa 409. */
  private async transaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
    try {
      return await this.prisma.$transaction(fn);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw nameTaken();
      throw err;
    }
  }
}

function table(client: Prisma.TransactionClient, kind: EntryKind): EntryTable {
  return (kind === 'study_path' ? client.studyPath : client.skillArea) as unknown as EntryTable;
}

/** Solo i campi che cambiano davvero; `null` se non cambia nulla. */
function changes<T extends object>(current: T, dto: Partial<T>): Partial<T> | null {
  const data: Partial<T> = {};
  for (const key of Object.keys(dto) as (keyof T)[]) {
    if (dto[key] !== undefined && dto[key] !== current[key]) data[key] = dto[key];
  }
  return Object.keys(data).length ? data : null;
}

/** Nomi unici senza badare alle maiuscole: "vue" e "Vue" sono la stessa voce. */
export async function ensureNameFree(entries: EntryTable, name: string, exceptId?: string): Promise<void> {
  const clash = await entries.findFirst({
    where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { NOT: { id: exceptId } } : {}) },
    select: { id: true },
  });
  if (clash) throw nameTaken();
}

/** Una competenza nuova o spostata deve stare in un'area esistente e attiva. */
export async function ensureAreaUsable(tx: Prisma.TransactionClient, areaId: string): Promise<void> {
  const area = await tx.skillArea.findFirst({ where: { id: areaId, active: true }, select: { id: true } });
  if (!area) throw apiError(HttpStatus.BAD_REQUEST, 'SKILL_AREA_NOT_AVAILABLE', 'Area inesistente o disattivata');
}

function entrySnapshot(entry: CatalogEntryDto) {
  return { id: entry.id, name: entry.name, active: entry.active };
}

function skillSnapshot(skill: AdminSkillDto) {
  return { name: skill.name, active: skill.active, areaId: skill.area.id, status: skill.status };
}

const nameTaken = () => apiError(HttpStatus.CONFLICT, 'NAME_ALREADY_EXISTS', 'Esiste già una voce con questo nome');
export const skillNotFound = () => apiError(HttpStatus.NOT_FOUND, 'SKILL_NOT_FOUND', 'Competenza non trovata');
