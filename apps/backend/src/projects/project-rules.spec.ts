import { HttpException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { canTransition, decodeCursor, encodeCursor, matchesRole, projectImageUrl } from './project-rules.js';

describe('RF-08 · transizioni di stato', () => {
  it.each([
    ['IDEA', 'IN_CORSO'],
    ['IN_CORSO', 'IDEA'],
    ['IDEA', 'CONCLUSO'],
    ['IN_CORSO', 'CONCLUSO'],
    ['IDEA', 'ABBANDONATO'],
    ['IN_CORSO', 'ABBANDONATO'],
  ] as const)('%s → %s: permessa', (from, to) => {
    expect(canTransition(from, to)).toBe(true);
  });

  it.each([
    ['CONCLUSO', 'IDEA'],
    ['CONCLUSO', 'IN_CORSO'],
    ['ABBANDONATO', 'IDEA'],
    ['ABBANDONATO', 'CONCLUSO'],
    ['IDEA', 'IDEA'],
    ['IN_CORSO', 'IN_CORSO'],
  ] as const)('%s → %s: non permessa (CONCLUSO e ABBANDONATO sono definitivi)', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
  });
});

describe('RF-09 · badge "adatto a te"', () => {
  const vue = 'skill-vue';
  const figma = 'skill-figma';

  it('livello uguale o superiore al minimo: adatto', () => {
    const mine = new Map([[vue, 'AVANZATO' as const]]);
    expect(matchesRole([{ skillId: vue, minLevel: 'INTERMEDIO' }], mine)).toBe(true);
    expect(matchesRole([{ skillId: vue, minLevel: 'AVANZATO' }], mine)).toBe(true);
  });

  it('livello sotto il minimo: non adatto', () => {
    expect(matchesRole([{ skillId: vue, minLevel: 'AVANZATO' }], new Map([[vue, 'BASE' as const]]))).toBe(false);
  });

  it('serve avere tutte le competenze; minimo vuoto = qualsiasi livello', () => {
    const mine = new Map([[vue, 'BASE' as const]]);
    expect(matchesRole([{ skillId: vue, minLevel: null }], mine)).toBe(true);
    expect(
      matchesRole(
        [
          { skillId: vue, minLevel: null },
          { skillId: figma, minLevel: null },
        ],
        mine,
      ),
    ).toBe(false);
  });

  it('ruolo senza competenze richieste: mai "adatto"', () => {
    expect(matchesRole([], new Map([[vue, 'AVANZATO' as const]]))).toBe(false);
  });
});

describe('RF-08 · cursore del feed', () => {
  it('andata e ritorno', () => {
    const date = new Date('2026-12-14T09:30:00.123Z');
    const id = '1c7d2e54-ae3f-4b9c-87d2-3a5f9e0b2c4d';
    expect(decodeCursor(encodeCursor(date, id))).toEqual({ createdAt: date, id });
  });

  it('cursore inventato: 400 INVALID_CURSOR', () => {
    for (const bad of ['abc', Buffer.from('2026-01-01|non-uuid').toString('base64url'), '']) {
      try {
        decodeCursor(bad);
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(HttpException);
        expect(((err as HttpException).getResponse() as { code: string }).code).toBe('INVALID_CURSOR');
      }
    }
  });
});

describe('copertina', () => {
  it('URL con la versione presa dal nome del file; null senza immagine', () => {
    expect(projectImageUrl('p1', 'projects/abc-123.webp')).toContain('/api/projects/p1/image?v=abc-123&exp=');
    expect(projectImageUrl('p1', null)).toBeNull();
  });
});
