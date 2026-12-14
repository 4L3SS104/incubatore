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
