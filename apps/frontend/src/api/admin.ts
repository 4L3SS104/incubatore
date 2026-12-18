import { api } from './client';

// ─── RF-02 · Approvazioni e dashboard admin ───

export interface PendingUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  domain: string;
  studyPath: string | null;
  /** UTC ISO 8601 */
  createdAt: string;
  emailVerifiedAt: string | null;
}

export interface PendingUsers {
  verified: PendingUser[];
  unverified: PendingUser[];
}

export interface AdminCounts {
  pendingUsers: number;
  openReports: number;
  pendingSkills: number;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  targetType: string;
  targetId: string;
  reason: string | null;
  details: Record<string, unknown> | null;
  createdAt: string;
  admin: { id: string; firstName: string; lastName: string };
}

export interface AdminDashboard {
  counts: AdminCounts;
  recentLog: AuditLogEntry[];
}

export interface BulkApproveResult {
  approved: string[];
  skipped: { id: string; code: string }[];
}

const post = (body: unknown = {}): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });

export const getAdminDashboard = () => api<AdminDashboard>('/admin/dashboard');
export const getAdminCounts = () => api<AdminCounts>('/admin/counts');
export const listPendingUsers = () => api<PendingUsers>('/admin/pending-users');
export const approveUser = (id: string) => api<{ id: string; status: 'ATTIVO' }>(`/admin/users/${id}/approve`, post());
export const bulkApproveUsers = (ids: string[]) => api<BulkApproveResult>('/admin/users/bulk-approve', post({ ids }));
export const rejectUser = (id: string, reason?: string) =>
  api<{ id: string; status: 'RIFIUTATO' }>(`/admin/users/${id}/reject`, post(reason ? { reason } : {}));

// ─── RF-03 · Utenti, domini e log admin ───

export type UserRole = 'STUDENTE' | 'DOCENTE' | 'ADMIN';
export type AccountStatus = 'IN_ATTESA' | 'ATTIVO' | 'RIFIUTATO' | 'SOSPESO' | 'ELIMINATO';
export const USER_ROLES: UserRole[] = ['STUDENTE', 'DOCENTE', 'ADMIN'];
export const ACCOUNT_STATUSES: AccountStatus[] = ['IN_ATTESA', 'ATTIVO', 'SOSPESO', 'RIFIUTATO', 'ELIMINATO'];
export const ADMIN_ACTIONS = [
  'ACCOUNT_APPROVATO',
  'ACCOUNT_RIFIUTATO',
  'RUOLO_CAMBIATO',
  'ACCOUNT_SOSPESO',
  'ACCOUNT_RIATTIVATO',
  'DOMINIO_MODIFICATO',
  'CATALOGO_MODIFICATO',
  'COMPETENZA_APPROVATA',
  'COMPETENZA_RIFIUTATA',
  'SEGNALAZIONE_GESTITA',
  'CONTENUTO_NASCOSTO',
  'CONTENUTO_RIPRISTINATO',
  'ACCOUNT_CREATO',
  'ACCOUNT_ELIMINATO',
  'LINK_PASSWORD_CREATO',
] as const;

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
  status: AccountStatus;
  statusReason: string | null;
  avatarUrl: string | null;
  /** UTC ISO 8601 */
  createdAt: string;
}

export interface CreateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  role: UserRole;
}

/** Link monouso per scegliere la password: arriva una volta sola. */
export interface PasswordLink {
  url: string;
  /** UTC ISO 8601 */
  expiresAt: string;
}

export interface CreatedAccount {
  user: AdminUser;
  passwordLink: PasswordLink;
}

export interface AdminUsersPage extends Page<AdminUser> {
  /** Admin attivi: con uno solo non si può declassare né sospendere. */
  activeAdmins: number;
}

export interface AdminUsersQuery {
  page?: number;
  pageSize?: number;
  role?: UserRole | null;
  status?: AccountStatus | null;
  q?: string;
}

export interface EmailDomain {
  id: string;
  domain: string;
  active: boolean;
  users: number;
  createdAt: string;
}

export interface AuditLogQuery {
  page?: number;
  pageSize?: number;
  adminId?: string | null;
  action?: string | null;
  /** UTC ISO 8601, compreso */
  from?: string | null;
  to?: string | null;
}

/** Query string senza i filtri vuoti. */
export function toQuery(params: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export const listAdminUsers = (query: AdminUsersQuery) => api<AdminUsersPage>(`/admin/users${toQuery(query)}`);
export const changeUserRole = (id: string, role: UserRole) =>
  api<AdminUser>(`/admin/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ role }) });
export const suspendUser = (id: string, reason: string) => api<AdminUser>(`/admin/users/${id}/suspend`, post({ reason }));
export const reactivateUser = (id: string) => api<AdminUser>(`/admin/users/${id}/reactivate`, post());

export const createUser = (input: CreateUserInput) => api<CreatedAccount>('/admin/users', post(input));
export const createPasswordLink = (id: string) => api<PasswordLink>(`/admin/users/${id}/password-link`, post());
export const deleteUser = (id: string, reason: string) =>
  api<void>(`/admin/users/${id}`, { method: 'DELETE', body: JSON.stringify({ reason }) });

export const listDomains = () => api<EmailDomain[]>('/admin/domains');
export const addDomain = (domain: string) => api<EmailDomain>('/admin/domains', post({ domain }));
export const setDomainActive = (id: string, active: boolean) =>
  api<EmailDomain>(`/admin/domains/${id}`, { method: 'PATCH', body: JSON.stringify({ active }) });

export const listAuditLog = (query: AuditLogQuery) => api<Page<AuditLogEntry>>(`/admin/audit-log${toQuery(query)}`);
