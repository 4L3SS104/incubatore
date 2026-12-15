import {
  PROJECT_LIMITS,
  type ProjectDetail,
  type RoleInput,
  type RoleSkillInput,
  type SkillLevel,
} from '@/api/projects';

/** Competenza scelta in un ruolo, con il nome per mostrarla. */
export interface SkillDraft {
  skillId: string;
  name: string;
  minLevel: SkillLevel | null;
}

/** Un blocco "ruolo" del form. `id` c'è solo per i ruoli già salvati (in modifica). */
export interface RoleDraft {
  key: string;
  id?: string;
  title: string;
  description: string;
  seats: number;
  skills: SkillDraft[];
  /** Posti già occupati: in modifica i posti non scendono sotto questo numero. */
  seatsTaken: number;
}

export interface ProjectDraft {
  title: string;
  description: string;
  roles: RoleDraft[];
}

let counter = 0;
const newKey = () => `role-${++counter}`;

export function emptyRole(): RoleDraft {
  return { key: newKey(), title: '', description: '', seats: 1, skills: [], seatsTaken: 0 };
}

export function emptyDraft(): ProjectDraft {
  return { title: '', description: '', roles: [emptyRole()] };
}

/** Bozza a partire dal progetto salvato (pagina Modifica). */
export function draftFromProject(project: ProjectDetail): ProjectDraft {
  return {
    title: project.title,
    description: project.description,
    roles: project.roles.map((r) => ({
      key: newKey(),
      id: r.id,
      title: r.title,
      description: r.description ?? '',
      seats: r.seats,
      skills: r.skills.map((s) => ({ skillId: s.skillId, name: s.name, minLevel: s.minLevel })),
      seatsTaken: r.seatsTaken,
    })),
  };
}

/**
 * Errori del form: chiave del campo → chiave di it.json.
 * Campi: `title`, `description`, `roles`, `role.<key>.title`, `role.<key>.seats`, `role.<key>.skills`.
 */
export function validateDraft(draft: ProjectDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = draft.title.trim();
  if (!title) errors.title = 'projects.form.errors.titleRequired';
  else if (title.length > PROJECT_LIMITS.titleMax) errors.title = 'projects.form.errors.tooLong';
  const description = draft.description.trim();
  if (!description) errors.description = 'projects.form.errors.descriptionRequired';
  else if (description.length > PROJECT_LIMITS.descriptionMax) errors.description = 'projects.form.errors.tooLong';

  if (draft.roles.length === 0) errors.roles = 'projects.form.errors.rolesRequired';
  if (draft.roles.length > PROJECT_LIMITS.rolesMax) errors.roles = 'projects.form.errors.tooManyRoles';

  for (const role of draft.roles) {
    const roleTitle = role.title.trim();
    if (!roleTitle) errors[`role.${role.key}.title`] = 'projects.form.errors.roleTitleRequired';
    else if (roleTitle.length > PROJECT_LIMITS.roleTitleMax) errors[`role.${role.key}.title`] = 'projects.form.errors.tooLong';
    if (role.description.trim().length > PROJECT_LIMITS.roleDescriptionMax) {
      errors[`role.${role.key}.description`] = 'projects.form.errors.tooLong';
    }
    if (!Number.isInteger(role.seats) || role.seats < 1 || role.seats > PROJECT_LIMITS.seatsMax) {
      errors[`role.${role.key}.seats`] = 'projects.form.errors.seatsInvalid';
    } else if (role.seats < role.seatsTaken) {
      errors[`role.${role.key}.seats`] = 'projects.form.errors.seatsBelowTaken';
    }
    if (role.skills.length > PROJECT_LIMITS.skillsPerRoleMax) {
      errors[`role.${role.key}.skills`] = 'projects.form.errors.tooManySkills';
    }
  }
  return errors;
}

const skillsInput = (skills: SkillDraft[]): RoleSkillInput[] =>
  skills.map((s) => ({ skillId: s.skillId, minLevel: s.minLevel }));

export function roleInput(role: RoleDraft): RoleInput {
  return {
    title: role.title.trim(),
    description: role.description.trim() || null,
    seats: role.seats,
    skills: skillsInput(role.skills),
  };
}

/** Corpo di `POST /projects`. */
export function createInput(draft: ProjectDraft) {
  return { title: draft.title.trim(), description: draft.description.trim(), roles: draft.roles.map(roleInput) };
}

export interface EditPlan {
  project: { title?: string; description?: string } | null;
  changedRoles: { roleId: string; changes: Partial<RoleInput> }[];
  newRoles: RoleInput[];
}

const sameSkills = (a: RoleSkillInput[], b: RoleSkillInput[]) =>
  a.length === b.length && a.every((s, i) => s.skillId === b[i].skillId && s.minLevel === b[i].minLevel);

/** Cosa mandare al backend in modifica: solo i campi cambiati (così lo storico registra solo i veri cambi di posti). */
export function planEdit(original: ProjectDetail, draft: ProjectDraft): EditPlan {
  const title = draft.title.trim();
  const description = draft.description.trim();
  const projectChanges = {
    ...(title !== original.title ? { title } : {}),
    ...(description !== original.description ? { description } : {}),
  };

  const changedRoles: EditPlan['changedRoles'] = [];
  const newRoles: RoleInput[] = [];
  for (const role of draft.roles) {
    const input = roleInput(role);
    const saved = role.id ? original.roles.find((r) => r.id === role.id) : undefined;
    if (!saved) {
      newRoles.push(input);
      continue;
    }
    const changes: Partial<RoleInput> = {
      ...(input.title !== saved.title ? { title: input.title } : {}),
      ...(input.description !== saved.description ? { description: input.description } : {}),
      ...(input.seats !== saved.seats ? { seats: input.seats } : {}),
      ...(!sameSkills(input.skills, skillsInput(saved.skills)) ? { skills: input.skills } : {}),
    };
    if (Object.keys(changes).length > 0) changedRoles.push({ roleId: saved.id, changes });
  }
  return { project: Object.keys(projectChanges).length ? projectChanges : null, changedRoles, newRoles };
}

const IMAGE_MIME = ['image/jpeg', 'image/png', 'image/webp'];

/** Controllo dell'immagine prima dell'invio (il backend ricontrolla dal contenuto). */
export function imageError(file: File): string | null {
  if (!IMAGE_MIME.includes(file.type)) return 'projects.errors.FILE_TYPE_NOT_ALLOWED';
  if (file.size > PROJECT_LIMITS.imageMaxBytes) return 'projects.errors.FILE_TOO_LARGE';
  return null;
}
