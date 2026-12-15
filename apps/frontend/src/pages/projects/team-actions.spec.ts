import { describe, expect, it } from 'vitest';
import type { TeamMember } from '@/api/members';
import { canLeave, canRemove, transferCandidates } from './team-actions';

const ME = 'me-1';

const member = (id: string, over: Partial<TeamMember> = {}): TeamMember => ({
  user: { id, firstName: id, lastName: 'X', role: 'STUDENTE', availability: 'DISPONIBILE', avatarUrl: null },
  roleId: 'r1',
  roleTitle: 'Sviluppatore',
  isOwner: false,
  joinedAt: '2026-12-01T10:00:00.000Z',
  leftAt: null,
  ...over,
});

/** Quello che serve dal dettaglio del progetto: stato e permessi calcolati dal backend. */
const project = (over: { status?: 'APERTO' | 'CONCLUSO'; canEdit?: boolean; canLeave?: boolean } = {}) => ({
  status: over.status ?? 'APERTO',
  permissions: { canEdit: over.canEdit ?? true, canLeave: over.canLeave ?? false },
});

describe('azioni sul team (RF-12)', () => {
  it('Rimuovi: solo il proprietario (che può modificare), su un membro attivo che non è il proprietario', () => {
    expect(canRemove(project(), member('u2'))).toBe(true);
    expect(canRemove(project(), member(ME, { isOwner: true }))).toBe(false);
    expect(canRemove(project(), member('u3', { leftAt: '2026-12-10T09:00:00.000Z' }))).toBe(false);
    expect(canRemove(project({ canEdit: false }), member('u2'))).toBe(false);
  });

  it('progetto concluso: niente Rimuovi né Esci (sola lettura)', () => {
    expect(canRemove(project({ status: 'CONCLUSO' }), member('u2'))).toBe(false);
    expect(canLeave(project({ status: 'CONCLUSO', canEdit: false, canLeave: true }))).toBe(false);
  });

  it('Esci: chi è membro e non proprietario (permesso del backend)', () => {
    expect(canLeave(project({ canEdit: false, canLeave: true }))).toBe(true);
    expect(canLeave(project({ canEdit: true, canLeave: false }))).toBe(false);
  });

  it('Passa proprietà: i membri attivi diversi dal proprietario; nessuno se non si può modificare', () => {
    const team = { active: [member(ME, { isOwner: true, roleId: null }), member('u2'), member('u3')], past: [member('u4', { leftAt: '2026-12-10T09:00:00.000Z' })] };
    expect(transferCandidates(project(), team).map((m) => m.user.id)).toEqual(['u2', 'u3']);
    expect(transferCandidates(project({ canEdit: false }), team)).toEqual([]);
    expect(transferCandidates(project({ status: 'CONCLUSO' }), team)).toEqual([]);
  });
});
