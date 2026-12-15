import { Injectable } from '@nestjs/common';
import type { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service.js';
import type { PeoplePageDto, PeopleSearchQueryDto } from './dto/search.dto.js';
import { peopleWhere } from './people-filters.js';
import { comparePeople, personSelect, toPersonResult } from './people-results.js';

export const DEFAULT_PAGE_SIZE = 20;

/**
 * RF-13: ricerca persone (Esplora › Persone).
 * Il filtro lo fa il DB; l'ordine ("più competenze cercate dimostrate" prima) Prisma non lo sa fare,
 * quindi si ordina qui e poi si taglia la pagina. Va bene con gli utenti di una scuola (centinaia).
 */
@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  async people(query: PeopleSearchQueryDto, viewer: { role: UserRole }, now: Date = new Date()): Promise<PeoplePageDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const searched = query.skillIds ?? [];

    const rows = await this.prisma.user.findMany({ where: peopleWhere(query, viewer, now), select: personSelect });
    const items = rows
      .sort(comparePeople(searched, now))
      .slice((page - 1) * pageSize, page * pageSize)
      .map((row) => toPersonResult(row, searched, now));
    return { items, total: rows.length, page, pageSize };
  }
}
