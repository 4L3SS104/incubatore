import { describe, expect, it } from 'vitest';
import { ProjectAccess } from './project-access.js';
import { permissions } from './project-view.service.js';

const owner = { id: 'owner', role: 'STUDENTE' as const };
const other = { id: 'other', role: 'DOCENTE' as const };
const admin = { id: 'admin', role: 'ADMIN' as const };
const base = { ownerId: 'owner', deletedAt: null, hiddenAt: null };

describe('ProjectAccess · chi vede un progetto (§5.2)', () => {
  it('progetto normale: tutti', () => {
    for (const v of [owner, other, admin]) expect(ProjectAccess.canSee(base, v)).toBe(true);
  });

  it('nascosto dalla moderazione: solo admin e proprietario', () => {
    const hidden = { ...base, hiddenAt: new Date() };
    expect(ProjectAccess.canSee(hidden, owner)).toBe(true);
    expect(ProjectAccess.canSee(hidden, admin)).toBe(true);
    expect(ProjectAccess.canSee(hidden, other)).toBe(false);
  });

  it('eliminato: solo admin', () => {
    const deleted = { ...base, deletedAt: new Date() };
    expect(ProjectAccess.canSee(deleted, admin)).toBe(true);
    expect(ProjectAccess.canSee(deleted, owner)).toBe(false);
  });
});

describe('Permessi nel dettaglio: pulsanti per chi guarda (U3)', () => {
  const flags = { isAdmin: false, isOwner: false, isMember: false, status: 'IDEA' as const, deleted: false };

  it('visitatore: candidarsi e segnalare', () => {
    const p = permissions(flags);
    expect(p).toMatchObject({ canApply: true, canReport: true, canEdit: false, canViewLog: false, canLeave: false });
  });

  it('membro: esce e vede lo storico, non segnala e non si candida', () => {
    const p = permissions({ ...flags, isMember: true });
    expect(p).toMatchObject({ canLeave: true, canViewLog: true, canReport: false, canApply: false, canEdit: false });
  });

  it('proprietario: gestisce tutto, non esce (prima passa la proprietà)', () => {
    const p = permissions({ ...flags, isOwner: true, isMember: true });
    expect(p).toMatchObject({
      canEdit: true,
      canChangeStatus: true,
      canManageRoles: true,
      canDelete: true,
      canViewApplications: true,
      canLeave: false,
      canReport: false,
    });
  });

  it('proprietario su CONCLUSO: sola lettura, ma può eliminare', () => {
    const p = permissions({ ...flags, isOwner: true, isMember: true, status: 'CONCLUSO' });
    expect(p).toMatchObject({ canEdit: false, canChangeStatus: false, canManageRoles: false, canDelete: true });
  });

  it('admin: modera e vede lo storico, non si candida e non segnala', () => {
    const p = permissions({ ...flags, isAdmin: true });
    expect(p).toMatchObject({ canModerate: true, canViewLog: true, canApply: false, canReport: false, canEdit: false });
  });

  it('progetto CONCLUSO: nessuna candidatura', () => {
    expect(permissions({ ...flags, status: 'CONCLUSO' }).canApply).toBe(false);
  });
});
