import { describe, expect, it } from 'vitest';
import type { ProjectDetail } from '@/api/projects';
import { createInput, draftFromProject, emptyDraft, imageError, planEdit, validateDraft } from './project-form';

const saved = {
  id: 'p1',
  title: 'App aule studio',
  description: 'Prenotare le aule',
  roles: [
    {
      id: 'r1',
      title: 'Backend',
      description: null,
      seats: 2,
      seatsTaken: 1,
      seatsFree: 1,
      status: 'APERTO',
      skills: [{ skillId: 's1', name: 'NestJS', minLevel: 'BASE' }],
      matchesMe: false,
    },
  ],
} as unknown as ProjectDetail;

describe('validateDraft', () => {
  it('form vuoto: titolo, descrizione e nome del ruolo obbligatori', () => {
    const draft = emptyDraft();
    const errors = validateDraft(draft);
    expect(errors.title).toBe('projects.form.errors.titleRequired');
    expect(errors.description).toBe('projects.form.errors.descriptionRequired');
    expect(errors[`role.${draft.roles[0].key}.title`]).toBe('projects.form.errors.roleTitleRequired');
  });

  it('serve almeno un ruolo', () => {
    expect(validateDraft({ title: 'X', description: 'Y', roles: [] }).roles).toBe('projects.form.errors.rolesRequired');
  });

  it('in modifica i posti non scendono sotto quelli occupati', () => {
    const draft = draftFromProject(saved);
    draft.roles[0].seats = 0;
    expect(validateDraft(draft)[`role.${draft.roles[0].key}.seats`]).toBe('projects.form.errors.seatsInvalid');
    draft.roles[0].seats = 1;
    expect(validateDraft(draft)).toEqual({});
    const taken = draftFromProject({ ...saved, roles: [{ ...saved.roles[0], seatsTaken: 2 }] });
    taken.roles[0].seats = 1;
    expect(validateDraft(taken)[`role.${taken.roles[0].key}.seats`]).toBe('projects.form.errors.seatsBelowTaken');
  });

  it('solo spazi non vale come titolo', () => {
    expect(validateDraft({ ...draftFromProject(saved), title: '   ' }).title).toBe('projects.form.errors.titleRequired');
  });
});

describe('createInput', () => {
  it('testi ripuliti, descrizione del ruolo vuota = null', () => {
    const draft = emptyDraft();
    draft.title = '  Titolo ';
    draft.description = ' Descrizione ';
    draft.roles[0].title = ' Grafico ';
    draft.roles[0].skills = [{ skillId: 's2', name: 'Figma', minLevel: null }];
    expect(createInput(draft)).toEqual({
      title: 'Titolo',
      description: 'Descrizione',
      roles: [{ title: 'Grafico', description: null, seats: 1, skills: [{ skillId: 's2', minLevel: null }] }],
    });
  });
});

describe('planEdit', () => {
  it('niente cambiato: niente da mandare', () => {
    expect(planEdit(saved, draftFromProject(saved))).toEqual({ project: null, changedRoles: [], newRoles: [] });
  });

  it('manda solo i campi cambiati e i ruoli nuovi', () => {
    const draft = draftFromProject(saved);
    draft.title = 'Nuovo titolo';
    draft.roles[0].seats = 3;
    draft.roles[0].skills[0].minLevel = 'AVANZATO';
    draft.roles.push({ key: 'k', title: 'Designer', description: '', seats: 1, skills: [], seatsTaken: 0 });

    expect(planEdit(saved, draft)).toEqual({
      project: { title: 'Nuovo titolo' },
      changedRoles: [{ roleId: 'r1', changes: { seats: 3, skills: [{ skillId: 's1', minLevel: 'AVANZATO' }] } }],
      newRoles: [{ title: 'Designer', description: null, seats: 1, skills: [] }],
    });
  });
});

describe('imageError', () => {
  it('accetta JPG, PNG, WebP fino a 5 MB', () => {
    expect(imageError(new File(['x'], 'a.png', { type: 'image/png' }))).toBeNull();
    expect(imageError(new File(['x'], 'a.gif', { type: 'image/gif' }))).toBe('projects.errors.FILE_TYPE_NOT_ALLOWED');
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.jpg', { type: 'image/jpeg' });
    expect(imageError(big)).toBe('projects.errors.FILE_TOO_LARGE');
  });
});
