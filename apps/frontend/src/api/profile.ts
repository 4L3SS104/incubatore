import type { UserRole } from '@/stores/auth';
import { api, ApiError } from './client';
import type { Availability, ProjectStatus, SkillLevel } from './projects';

export type AvailabilityPurpose = 'SCOLASTICI' | 'PERSONALI' | 'STARTUP';
export type ContributionType = 'SVILUPPO' | 'DESIGN' | 'CONTENUTI' | 'MARKETING' | 'ORGANIZZAZIONE' | 'CONSULENZA';
export type ChoosableAvailability = Exclude<Availability, 'DA_AGGIORNARE'>;

export const AVAILABILITY_CHOICES: ChoosableAvailability[] = ['DISPONIBILE', 'POCO_DISPONIBILE', 'NON_DISPONIBILE'];
export const AVAILABILITY_PURPOSES: AvailabilityPurpose[] = ['SCOLASTICI', 'PERSONALI', 'STARTUP'];
export const CONTRIBUTION_TYPES: ContributionType[] = ['SVILUPPO', 'DESIGN', 'CONTENUTI', 'MARKETING', 'ORGANIZZAZIONE', 'CONSULENZA'];
export const PROFILE_LIMITS = { nameMax: 60, bioMax: 500, proofsPerSkill: 3, proofTitleMax: 100, urlMax: 500, studyYearMax: 3, links: 5, linkLabelMax: 40 } as const;

export interface Ref {
  id: string;
  name: string;
}

/** Link esterno del profilo (portfolio, GitHub…). */
export interface ProfileLink {
  label: string;
  url: string;
}

export interface SkillProof {
  id: string;
  title: string;
  url: string | null;
  imageUrl: string | null;
  hidden: boolean;
}

export interface ProfileSkill {
  skillId: string;
  name: string;
  area: Ref;
  level: SkillLevel;
  proven: boolean;
  proofs: SkillProof[];
}

export interface Profile {
  id: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  email: string | null;
  avatarUrl: string | null;
  bio: string | null;
  studyPath: Ref | null;
  studyYear: number | null;
  links: ProfileLink[];
  availability: Availability;
  availableUntil: string | null;
  hoursPerWeek: number | null;
  availabilityPurposes: AvailabilityPurpose[];
  contributionTypes: ContributionType[];
  skills: ProfileSkill[];
  counts: { skills: number; projects: number; proposals: number };
  isMe: boolean;
  hidden: boolean;
  onboardingDoneAt: string | null;
}

export interface ProfileProject {
  id: string;
  title: string;
  status: ProjectStatus;
  imageUrl: string | null;
  roleTitle: string | null;
  isOwner: boolean;
  current: boolean;
  joinedAt: string;
  leftAt: string | null;
}

export interface AvailabilityInput {
  availability: ChoosableAvailability;
  until: string | null;
  hoursPerWeek: number | null;
  purposes: AvailabilityPurpose[];
  contributions: ContributionType[];
}

export interface OnboardingInput {
  studyPathId: string | null;
  skills: { skillId: string; level: SkillLevel }[];
  availability?: AvailabilityInput;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

function upload(path: string, file: File) {
  const body = new FormData();
  body.append('image', file);
  return api<Profile>(path, { method: 'POST', body });
}

export const getProfile = (id: string) => api<Profile>(`/users/${id}`);
export const getMyProfile = () => api<Profile>('/me/profile');
export const getUserProjects = (id: string) => api<ProfileProject[]>(`/users/${id}/projects`);
export const getUserProposals = (id: string) => api<ProfileProject[]>(`/users/${id}/proposals`);

export interface ProfileChanges {
  firstName?: string;
  lastName?: string;
  bio?: string | null;
  studyPathId?: string | null;
  studyYear?: number | null;
  links?: ProfileLink[];
}

export const updateProfile = (changes: ProfileChanges) =>
  api<Profile>('/me/profile', json('PATCH', changes));
export const uploadAvatar = (file: File) => upload('/me/avatar', file);
export const removeAvatar = () => api<Profile>('/me/avatar', { method: 'DELETE' });
export const updateAvailability = (input: AvailabilityInput) => api<Profile>('/me/availability', json('PATCH', input));

export const completeOnboarding = (input: OnboardingInput) => api<Profile>('/me/onboarding', json('POST', input));
export const skipOnboarding = () => api<void>('/me/onboarding/skip', json('POST'));

export const setMySkill = (skillId: string, level: SkillLevel) =>
  api<Profile>(`/me/skills/${skillId}`, json('PUT', { level }));
export const removeMySkill = (skillId: string) => api<Profile>(`/me/skills/${skillId}`, { method: 'DELETE' });
export const addProof = (skillId: string, proof: { title: string; url: string | null }) =>
  api<Profile>(`/me/skills/${skillId}/proofs`, json('POST', proof));
export const updateProof = (proofId: string, proof: { title?: string; url?: string | null }) =>
  api<Profile>(`/me/proofs/${proofId}`, json('PATCH', proof));
export const removeProof = (proofId: string) => api<Profile>(`/me/proofs/${proofId}`, { method: 'DELETE' });
export const uploadProofImage = (proofId: string, file: File) => upload(`/me/proofs/${proofId}/image`, file);
export const removeProofImage = (proofId: string) => api<Profile>(`/me/proofs/${proofId}/image`, { method: 'DELETE' });

const KNOWN_ERRORS = new Set([
  'USER_NOT_FOUND',
  'SKILL_NOT_AVAILABLE',
  'SKILL_NOT_IN_PROFILE',
  'STUDY_PATH_NOT_AVAILABLE',
  'TOO_MANY_PROOFS',
  'PROOF_NOT_FOUND',
  'PROOF_TITLE_REQUIRED',
  'URL_INVALID',
  'LINK_LABEL_REQUIRED',
  'TOO_MANY_LINKS',
  'STUDY_YEAR_INVALID',
  'NAME_REQUIRED',
  'UNTIL_IN_PAST',
  'UNTIL_TOO_FAR',
  'UNTIL_INVALID',
  'HOURS_INVALID',
  'FILE_TYPE_NOT_ALLOWED',
  'FILE_TOO_LARGE',
  'IMAGE_REQUIRED',
  'FORBIDDEN',
  'NETWORK_ERROR',
]);

/** Chiave di it.json per l'errore di un'operazione sul profilo. */
export function profileErrorKey(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 413) return 'profile.errors.FILE_TOO_LARGE';
    if (KNOWN_ERRORS.has(err.code)) return `profile.errors.${err.code}`;
  }
  return 'profile.errors.generic';
}
