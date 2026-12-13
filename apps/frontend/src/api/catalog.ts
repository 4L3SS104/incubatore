import { api } from './client';

export interface StudyPath {
  id: string;
  name: string;
}

export interface SkillArea {
  id: string;
  name: string;
}

export interface Skill {
  id: string;
  name: string;
  area: SkillArea;
}

export type SkillStatus = 'PROPOSTA' | 'APPROVATA' | 'RIFIUTATA';

/** Percorso di studio o area, come li vede l'admin (anche disattivati). */
export interface CatalogEntry {
  id: string;
  name: string;
  active: boolean;
}

export type CatalogEntryKind = 'study-paths' | 'skill-areas';

export interface AdminSkill {
  id: string;
  name: string;
  status: SkillStatus;
  active: boolean;
  area: SkillArea;
  proposedBy: { id: string; firstName: string; lastName: string } | null;
  createdAt: string;
  reviewedAt: string | null;
}

export interface AdminSkillFilter {
  areaId?: string;
  status?: SkillStatus;
  active?: boolean;
  q?: string;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

function query(params: Record<string, string | boolean | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

// ─── Utenti ───

export const listStudyPaths = () => api<StudyPath[]>('/study-paths');
export const listSkillAreas = () => api<SkillArea[]>('/skill-areas');
export const listSkills = (filter: { areaId?: string; q?: string } = {}) =>
  api<Skill[]>(`/skills${query(filter)}`);
export const proposeSkill = (name: string, areaId: string) =>
  api<AdminSkill>('/skills/proposals', json('POST', { name, areaId }));

// ─── Admin ───

export const adminListEntries = (kind: CatalogEntryKind) => api<CatalogEntry[]>(`/admin/${kind}`);
export const adminCreateEntry = (kind: CatalogEntryKind, name: string) =>
  api<CatalogEntry>(`/admin/${kind}`, json('POST', { name }));
export const adminUpdateEntry = (kind: CatalogEntryKind, id: string, changes: { name?: string; active?: boolean }) =>
  api<CatalogEntry>(`/admin/${kind}/${id}`, json('PATCH', changes));

export const adminListSkills = (filter: AdminSkillFilter = {}) =>
  api<AdminSkill[]>(`/admin/skills${query({ ...filter })}`);
export const adminCreateSkill = (name: string, areaId: string) =>
  api<AdminSkill>('/admin/skills', json('POST', { name, areaId }));
export const adminUpdateSkill = (id: string, changes: { name?: string; areaId?: string; active?: boolean }) =>
  api<AdminSkill>(`/admin/skills/${id}`, json('PATCH', changes));

export const adminListProposals = () => api<AdminSkill[]>('/admin/skills/proposals');
export const adminCountProposals = () => api<{ count: number }>('/admin/skills/proposals/count');
export const adminApproveSkill = (id: string, changes: { name?: string; areaId?: string } = {}) =>
  api<AdminSkill>(`/admin/skills/${id}/approve`, json('POST', changes));
export const adminRejectSkill = (id: string, reason?: string) =>
  api<AdminSkill>(`/admin/skills/${id}/reject`, json('POST', reason ? { reason } : {}));
