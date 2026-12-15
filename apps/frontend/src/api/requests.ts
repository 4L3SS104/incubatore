import { api, ApiError } from './client';
import type { ProjectStatus, SkillLevel, UserChipData } from './projects';

export type RequestStatus = 'IN_ATTESA' | 'ACCETTATA' | 'RIFIUTATA' | 'RITIRATA' | 'SCADUTA' | 'ANNULLATA';
export type InviteWarning = 'NON_DISPONIBILE' | 'ALREADY_INVITED_TO_PROJECT';

export const REQUEST_LIMITS = { messageMax: 1000, responseMax: 500 } as const;

export interface RequestProject {
  id: string;
  title: string;
  status: ProjectStatus;
  imageUrl: string | null;
  /** false se eliminato o nascosto: niente link. */
  available: boolean;
}

export interface ApplicantSkill {
  skillId: string;
  name: string;
  level: SkillLevel | null;
  minLevel: SkillLevel | null;
  proven: boolean;
}

interface RequestBase {
  id: string;
  status: RequestStatus;
  responseMessage: string | null;
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
  project: RequestProject;
  role: { id: string; title: string };
}

export interface Application extends RequestBase {
  message: string;
  applicant: UserChipData;
  applicantSkills: ApplicantSkill[];
}

export interface Invitation extends RequestBase {
  message: string | null;
  inviter: UserChipData;
  invitee: UserChipData;
}

export interface InvitableProject {
  id: string;
  title: string;
  userIsMember: boolean;
  roles: { id: string; title: string; seatsFree: number; alreadyInvited: boolean }[];
}

export interface RequestSummary {
  applicationsSent: number;
  invitationsSent: number;
  invitationsReceived: number;
  applicationsReceived: number;
}

const post = <T>(path: string, body: unknown = {}) => api<T>(path, { method: 'POST', body: JSON.stringify(body) });
const filter = (status?: RequestStatus) => (status ? `?status=${status}` : '');

// RF-10 · candidature
export const applyToRole = (roleId: string, message: string) => post<Application>(`/roles/${roleId}/applications`, { message });
export const withdrawApplication = (id: string) => post<Application>(`/applications/${id}/withdraw`);
export const acceptApplication = (id: string, message: string | null) => post<Application>(`/applications/${id}/accept`, { message });
export const rejectApplication = (id: string, message: string | null) => post<Application>(`/applications/${id}/reject`, { message });
export const getMyApplications = (status?: RequestStatus) => api<Application[]>(`/me/applications${filter(status)}`);
export const getReceivedApplications = () => api<Application[]>('/me/received-applications');
export const getProjectRequests = (projectId: string) =>
  api<{ applications: Application[]; invitations: Invitation[] }>(`/projects/${projectId}/applications`);

// RF-11 · inviti
export const inviteToRole = (roleId: string, userId: string, message: string | null) =>
  post<{ invitation: Invitation; warnings: InviteWarning[] }>(`/roles/${roleId}/invitations`, { userId, message });
export const withdrawInvitation = (id: string) => post<Invitation>(`/invitations/${id}/withdraw`);
export const acceptInvitation = (id: string, message: string | null) => post<Invitation>(`/invitations/${id}/accept`, { message });
export const rejectInvitation = (id: string, message: string | null) => post<Invitation>(`/invitations/${id}/reject`, { message });
export const getReceivedInvitations = (status?: RequestStatus) => api<Invitation[]>(`/me/invitations/received${filter(status)}`);
export const getSentInvitations = (status?: RequestStatus) => api<Invitation[]>(`/me/invitations/sent${filter(status)}`);
export const getInvitableProjects = (userId: string) => api<InvitableProject[]>(`/me/projects/invitable?userId=${userId}`);

export const getRequestSummary = () => api<RequestSummary>('/me/requests/summary');

const KNOWN_ERRORS = new Set([
  'MESSAGE_REQUIRED',
  'MESSAGE_TOO_LONG',
  'ALREADY_APPLIED',
  'ALREADY_INVITED',
  'ALREADY_MEMBER',
  'ROLE_FULL',
  'ROLE_CLOSED',
  'ROLE_NOT_FOUND',
  'PROJECT_CONCLUDED',
  'PROJECT_NOT_FOUND',
  'REQUEST_NOT_PENDING',
  'REQUEST_EXPIRED',
  'APPLICATION_NOT_FOUND',
  'INVITATION_NOT_FOUND',
  'USER_NOT_INVITABLE',
  'USER_NOT_ACTIVE',
  'FORBIDDEN',
  'NETWORK_ERROR',
]);

/** Chiave di it.json per l'errore di un'operazione su candidature e inviti. */
export function requestErrorKey(err: unknown): string {
  if (err instanceof ApiError && KNOWN_ERRORS.has(err.code)) return `requests.errors.${err.code}`;
  return 'requests.errors.generic';
}

/** Giorni che mancano alla scadenza (0 = oggi). */
export function daysLeft(expiresAt: string, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 86400_000));
}
