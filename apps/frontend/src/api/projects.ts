import type { UserRole } from '@/stores/auth';
import { api, ApiError } from './client';

// Tipi come li restituisce il backend (RF-08, RF-09). Date in UTC ISO 8601.

export type ProjectStatus = 'IDEA' | 'IN_CORSO' | 'CONCLUSO' | 'ABBANDONATO';
export type RoleStatus = 'APERTO' | 'CHIUSO';
export type SkillLevel = 'BASE' | 'INTERMEDIO' | 'AVANZATO';
export type Availability = 'DISPONIBILE' | 'POCO_DISPONIBILE' | 'NON_DISPONIBILE' | 'DA_AGGIORNARE';
export type ProjectLogAction =
  | 'INGRESSO'
  | 'RIMOZIONE'
  | 'USCITA'
  | 'PASSAGGIO_PROPRIETA'
  | 'CAMBIO_STATO'
  | 'POSTI_MODIFICATI'
  | 'ELIMINAZIONE';

export const SKILL_LEVELS: SkillLevel[] = ['BASE', 'INTERMEDIO', 'AVANZATO'];

export interface UserChipData {
  id: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  availability: Availability;
  avatarUrl: string | null;
}

export interface RoleSkill {
  skillId: string;
  name: string;
  minLevel: SkillLevel | null;
}

export interface ProjectRole {
  id: string;
  title: string;
  description: string | null;
  seats: number;
  seatsTaken: number;
  seatsFree: number;
  status: RoleStatus;
  skills: RoleSkill[];
  matchesMe: boolean;
}

export interface ProjectCard {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  status: ProjectStatus;
  createdAt: string;
  owner: UserChipData;
  hidden: boolean;
  openRoles: ProjectRole[];
}

export interface FeedPage {
  items: ProjectCard[];
  nextCursor: string | null;
}

export interface ProjectMember {
  user: UserChipData;
  roleId: string | null;
  roleTitle: string | null;
  isOwner: boolean;
  joinedAt: string;
}

export interface ProjectPermissions {
  canEdit: boolean;
  canChangeStatus: boolean;
  canManageRoles: boolean;
  canDelete: boolean;
  canViewLog: boolean;
  canViewApplications: boolean;
  canApply: boolean;
  canLeave: boolean;
  canReport: boolean;
  canModerate: boolean;
}

export interface ProjectDetail {
  id: string;
  title: string;
  description: string;
  imageUrl: string | null;
  status: ProjectStatus;
  createdAt: string;
  updatedAt: string;
  concludedAt: string | null;
  hidden: boolean;
  deletedAt: string | null;
  deletionReason: string | null;
  owner: UserChipData;
  roles: ProjectRole[];
  members: ProjectMember[];
  permissions: ProjectPermissions;
  /** Le mie candidature in attesa su questo progetto (RF-10). */
  myApplications: { id: string; roleId: string }[];
  /** Candidature in attesa: solo per il proprietario, altrimenti 0. */
  pendingApplications: number;
}

export interface ProjectLogEntry {
  id: string;
  action: ProjectLogAction;
  actor: UserChipData;
  targetUser: UserChipData | null;
  roleTitle: string | null;
  reason: string | null;
  fromStatus: ProjectStatus | null;
  toStatus: ProjectStatus | null;
  oldSeats: number | null;
  newSeats: number | null;
  createdAt: string;
}

export interface RoleSkillInput {
  skillId: string;
  minLevel: SkillLevel | null;
}

export interface RoleInput {
  title: string;
  description: string | null;
  seats: number;
  skills: RoleSkillInput[];
}

export interface NewProject {
  title: string;
  description: string;
  roles: RoleInput[];
}

/** Limiti uguali a quelli del backend (`PROJECT_LIMITS`). */
export const PROJECT_LIMITS = {
  titleMax: 120,
  descriptionMax: 5000,
  rolesMax: 10,
  roleTitleMax: 80,
  roleDescriptionMax: 300,
  seatsMax: 20,
  skillsPerRoleMax: 10,
  imageMaxBytes: 5 * 1024 * 1024,
} as const;

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

export const getFeed = (cursor?: string | null, limit = 10) =>
  api<FeedPage>(`/projects/feed?limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
export const getProject = (id: string) => api<ProjectDetail>(`/projects/${id}`);
export const getProjectLog = (id: string) => api<ProjectLogEntry[]>(`/projects/${id}/log`);

export const createProject = (project: NewProject) => api<ProjectDetail>('/projects', json('POST', project));
export const updateProject = (id: string, changes: { title?: string; description?: string }) =>
  api<ProjectDetail>(`/projects/${id}`, json('PATCH', changes));
export const changeProjectStatus = (id: string, status: ProjectStatus) =>
  api<ProjectDetail>(`/projects/${id}/status`, json('POST', { status }));
export const deleteProject = (id: string, reason: string) => api<void>(`/projects/${id}`, json('DELETE', { reason }));

export function uploadProjectImage(id: string, file: File) {
  const body = new FormData();
  body.append('image', file);
  return api<ProjectDetail>(`/projects/${id}/image`, { method: 'POST', body });
}
export const removeProjectImage = (id: string) => api<ProjectDetail>(`/projects/${id}/image`, { method: 'DELETE' });

export const addRole = (projectId: string, role: RoleInput) =>
  api<ProjectDetail>(`/projects/${projectId}/roles`, json('POST', role));
export const updateRole = (projectId: string, roleId: string, changes: Partial<RoleInput>) =>
  api<ProjectDetail>(`/projects/${projectId}/roles/${roleId}`, json('PATCH', changes));
export const closeRole = (projectId: string, roleId: string) =>
  api<ProjectDetail>(`/projects/${projectId}/roles/${roleId}/close`, json('POST'));
export const reopenRole = (projectId: string, roleId: string) =>
  api<ProjectDetail>(`/projects/${projectId}/roles/${roleId}/reopen`, json('POST'));

/** Progetto chiuso per sempre: sola lettura. */
export const isFinished = (status: ProjectStatus): boolean => status === 'CONCLUSO' || status === 'ABBANDONATO';

/** Stati verso cui il proprietario può portare il progetto (stesse regole del backend). */
export function nextStatuses(status: ProjectStatus): ProjectStatus[] {
  if (status === 'IDEA') return ['IN_CORSO', 'CONCLUSO', 'ABBANDONATO'];
  if (status === 'IN_CORSO') return ['IDEA', 'CONCLUSO', 'ABBANDONATO'];
  return [];
}

const KNOWN_ERRORS = new Set([
  'PROJECT_NOT_FOUND',
  'PROJECT_CONCLUDED',
  'INVALID_STATUS_TRANSITION',
  'ROLE_NOT_FOUND',
  'SEATS_BELOW_TAKEN',
  'ROLE_ALREADY_CLOSED',
  'ROLE_ALREADY_OPEN',
  'ROLE_FULL',
  'SKILL_NOT_AVAILABLE',
  'TOO_MANY_ROLES',
  'ROLES_REQUIRED',
  'FILE_TYPE_NOT_ALLOWED',
  'FILE_TOO_LARGE',
  'IMAGE_REQUIRED',
  'REASON_REQUIRED',
  'FORBIDDEN',
  'NETWORK_ERROR',
]);

/** Chiave di it.json per l'errore di un'operazione su progetti e ruoli. */
export function projectErrorKey(err: unknown): string {
  if (err instanceof ApiError) {
    // Il limite di peso lo blocca multer prima del service: risponde 413 senza `code`.
    if (err.status === 413) return 'projects.errors.FILE_TOO_LARGE';
    if (KNOWN_ERRORS.has(err.code)) return `projects.errors.${err.code}`;
  }
  return 'projects.errors.generic';
}
