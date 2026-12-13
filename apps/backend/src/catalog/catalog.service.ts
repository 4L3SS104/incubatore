import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { SkillAreaDto, SkillDto } from './dto/skill.dto.js';
import type { StudyPathDto } from './dto/study-path.dto.js';

/** Lettura del catalogo per gli utenti: solo le voci attive (e, per le competenze, approvate). */
@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /** Percorsi di studio attivi, per i menu a tendina (registrazione, profilo, filtri). */
  listActiveStudyPaths(): Promise<StudyPathDto[]> {
    return this.prisma.studyPath.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  listActiveSkillAreas(): Promise<SkillAreaDto[]> {
    return this.prisma.skillArea.findMany({
      where: { active: true },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Competenze che si possono scegliere: approvate, attive e di un'area attiva.
   * Le proposte in attesa e quelle rifiutate o disattivate non compaiono mai.
   */
  listSelectableSkills(filter: { areaId?: string; q?: string } = {}): Promise<SkillDto[]> {
    return this.prisma.skill.findMany({
      where: {
        status: 'APPROVATA',
        active: true,
        area: { active: true },
        ...(filter.areaId ? { areaId: filter.areaId } : {}),
        ...(filter.q ? { name: { contains: filter.q, mode: 'insensitive' as const } } : {}),
      },
      select: { id: true, name: true, area: { select: { id: true, name: true } } },
      orderBy: { name: 'asc' },
    });
  }
}
