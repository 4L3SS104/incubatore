import { describe, expect, it } from 'vitest';
import type { ProjectMember } from '@/api/projects';
import { seatsPercent, teamPreview } from './project-detail-format';

const member = (id: string, joinedAt: string, isOwner = false): ProjectMember => ({
  user: { id, firstName: id, lastName: 'X', role: 'STUDENTE', availability: 'DISPONIBILE', avatarUrl: null },
  roleId: isOwner ? null : 'r1',
  roleTitle: isOwner ? null : 'Programmatore Vue',
  isOwner,
  joinedAt,
});

describe('dettaglio progetto come in Figma (05, D2)', () => {
  it('barra dei posti: percentuale occupata, mai sotto 0 né sopra 100, 0 se il ruolo non ha posti', () => {
    expect(seatsPercent(1, 2)).toBe(50);
    expect(seatsPercent(0, 1)).toBe(0);
    expect(seatsPercent(1, 3)).toBe(33);
    expect(seatsPercent(3, 2)).toBe(100);
    expect(seatsPercent(1, 0)).toBe(0);
  });

  it('card "Team" della colonna: prima il proprietario, poi dal più vecchio; al massimo 4 più il numero degli altri', () => {
    const members = [
      member('c', '2026-12-03T10:00:00.000Z'),
      member('a', '2026-12-01T10:00:00.000Z'),
      member('owner', '2026-12-05T10:00:00.000Z', true),
      member('b', '2026-12-02T10:00:00.000Z'),
      member('d', '2026-12-04T10:00:00.000Z'),
    ];
    const preview = teamPreview(members);
    expect(preview.shown.map((m) => m.user.id)).toEqual(['owner', 'a', 'b', 'c']);
    expect(preview.more).toBe(1);
    expect(teamPreview(members.slice(0, 2))).toEqual({ shown: [members[1], members[0]], more: 0 });
  });
});
