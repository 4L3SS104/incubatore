import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { StudyPathDto } from './dto/study-path.dto.js';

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
}
