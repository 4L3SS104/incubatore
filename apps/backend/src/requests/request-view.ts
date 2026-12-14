import type { Prisma, SkillLevel } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { ProjectAccess } from '../projects/project-access.js';
import { projectImageUrl } from '../projects/project-rules.js';
import { toUserChip, userChipSelect } from '../profile/user-chip.js';
import type { ApplicantSkillDto, ApplicationDto, InvitationDto, RequestProjectDto } from './dto/requests.dto.js';
import { effectiveStatus } from './request-rules.js';

type Viewer = Pick<AuthUser, 'id' | 'role'>;

const projectRefSelect = {
  id: true,
  title: true,
  status: true,
  imagePath: true,
  ownerId: true,
  deletedAt: true,
  hiddenAt: true,
} satisfies Prisma.ProjectSelect;

const roleRefSelect = {
  id: true,
  title: true,
  project: { select: projectRefSelect },
} satisfies Prisma.ProjectRoleSelect;

const requestFields = {
  id: true,
  status: true,
  responseMessage: true,
  createdAt: true,
  expiresAt: true,
  respondedAt: true,
} as const;

export const applicationSelect = {
  ...requestFields,
  message: true,
  applicant: { select: userChipSelect },
  role: { select: roleRefSelect },
} satisfies Prisma.ApplicationSelect;

/** Per il proprietario: anche le competenze del candidato confrontate con quelle del ruolo. */
export const applicationWithSkillsSelect = {
  ...applicationSelect,
  applicant: {
    select: {
      ...userChipSelect,
      skills: {
        select: { skillId: true, level: true, proofs: { where: { hiddenAt: null }, select: { id: true }, take: 1 } },
      },
    },
  },
  role: {
    select: {
      ...roleRefSelect,
      skills: { select: { skillId: true, minLevel: true, skill: { select: { name: true } } }, orderBy: { skill: { name: 'asc' } } },
    },
  },
} satisfies Prisma.ApplicationSelect;

export const invitationSelect = {
  ...requestFields,
  message: true,
  inviter: { select: userChipSelect },
  invitee: { select: userChipSelect },
  role: { select: roleRefSelect },
} satisfies Prisma.InvitationSelect;

type ProjectRef = Prisma.ProjectGetPayload<{ select: typeof projectRefSelect }>;
type ApplicationRow = Prisma.ApplicationGetPayload<{ select: typeof applicationSelect }>;
type ApplicationWithSkillsRow = Prisma.ApplicationGetPayload<{ select: typeof applicationWithSkillsSelect }>;
type InvitationRow = Prisma.InvitationGetPayload<{ select: typeof invitationSelect }>;

function projectRef(p: ProjectRef, viewer: Viewer): RequestProjectDto {
  return {
    id: p.id,
    title: p.title,
    status: p.status,
    imageUrl: projectImageUrl(p.id, p.imagePath),
    available: ProjectAccess.canSee(p, viewer),
  };
}

const dates = (r: { createdAt: Date; expiresAt: Date; respondedAt: Date | null }) => ({
  createdAt: r.createdAt.toISOString(),
  expiresAt: r.expiresAt.toISOString(),
  respondedAt: r.respondedAt?.toISOString() ?? null,
});

export function toApplication(r: ApplicationRow | ApplicationWithSkillsRow, viewer: Viewer, now = new Date()): ApplicationDto {
  let applicantSkills: ApplicantSkillDto[] = [];
  if ('skills' in r.role && 'skills' in r.applicant) {
    const mine = new Map<string, { level: SkillLevel; proven: boolean }>(
      r.applicant.skills.map((s) => [s.skillId, { level: s.level, proven: s.proofs.length > 0 }]),
    );
    applicantSkills = r.role.skills.map((s) => ({
      skillId: s.skillId,
      name: s.skill.name,
      minLevel: s.minLevel,
      level: mine.get(s.skillId)?.level ?? null,
      proven: mine.get(s.skillId)?.proven ?? false,
    }));
  }
  return {
    id: r.id,
    status: effectiveStatus(r, now),
    message: r.message,
    responseMessage: r.responseMessage,
    ...dates(r),
    project: projectRef(r.role.project, viewer),
    role: { id: r.role.id, title: r.role.title },
    applicant: toUserChip(r.applicant),
    applicantSkills,
  };
}

export function toInvitation(r: InvitationRow, viewer: Viewer, now = new Date()): InvitationDto {
  return {
    id: r.id,
    status: effectiveStatus(r, now),
    message: r.message,
    responseMessage: r.responseMessage,
    ...dates(r),
    project: projectRef(r.role.project, viewer),
    role: { id: r.role.id, title: r.role.title },
    inviter: toUserChip(r.inviter),
    invitee: toUserChip(r.invitee),
  };
}
