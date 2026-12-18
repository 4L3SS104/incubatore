import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { MIME_TYPES } from '../storage/file-type.js';
import { checkImage, type UploadedImage } from '../storage/image-upload.js';
import { StorageService } from '../storage/storage.service.js';
import { effectiveAvailability } from './availability.js';
import type {
  AvailabilityDto,
  OnboardingDto,
  ProfileDto,
  ProfileProjectDto,
  UpdateProfileDto,
} from './dto/profile.dto.js';
import { avatarUrl, fileVersion } from './user-chip.js';

type Viewer = Pick<AuthUser, 'id' | 'role'>;
type Db = Prisma.TransactionClient;

/** Un anno: oltre, "fino al" non ha senso (si sceglie "senza scadenza"). */
const MAX_UNTIL_MS = 366 * 24 * 3600 * 1000;

const profileSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  status: true,
  bio: true,
  avatarPath: true,
  profileHiddenAt: true,
  onboardingDoneAt: true,
  availability: true,
  availableUntil: true,
  hoursPerWeek: true,
  availabilityPurposes: true,
  contributionTypes: true,
  studyPath: { select: { id: true, name: true } },
  studyYear: true,
  links: { select: { label: true, url: true }, orderBy: { position: 'asc' } },
  skills: {
    select: {
      skillId: true,
      level: true,
      skill: { select: { name: true, area: { select: { id: true, name: true } } } },
      proofs: {
        select: { id: true, title: true, url: true, imagePath: true, hiddenAt: true },
        orderBy: { createdAt: 'asc' },
      },
    },
    orderBy: { skill: { name: 'asc' } },
  },
} satisfies Prisma.UserSelect;

export const userNotFound = () => apiError(HttpStatus.NOT_FOUND, 'USER_NOT_FOUND', 'Utente non trovato');

/** URL dell'immagine di una prova (rotta pubblica, come la copertina dei progetti). */
export const proofImageUrl = (id: string, imagePath: string | null) =>
  imagePath ? `/api/proofs/${id}/image?v=${fileVersion(imagePath)}` : null;

/**
 * RF-06 profilo e RF-07 disponibilità: lettura del profilo (3 schede), dati base, avatar,
 * onboarding e disponibilità. Competenze e prove sono in `MySkillsService`.
 */
@Injectable()
export class ProfileService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  // ─── Lettura ───

  /**
   * Profilo pubblico. Account non attivi: solo l'admin. Profilo nascosto: gli altri vedono solo nome e ruolo.
   * Prove nascoste dalla moderazione: solo l'admin.
   */
  async profile(userId: string, viewer: Viewer): Promise<ProfileDto> {
    const isAdmin = viewer.role === 'ADMIN';
    const isMe = userId === viewer.id;
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: profileSelect });
    if (!u || (!isAdmin && !isMe && u.status !== 'ATTIVO' && u.status !== 'SOSPESO')) throw userNotFound();

    const hidden = u.profileHiddenAt !== null;
    const full = !hidden || isMe || isAdmin;
    const counts = await this.counts(userId, viewer);
    const availability = effectiveAvailability(u);

    const skills = full
      ? u.skills.map((s) => {
          const proofs = s.proofs
            .filter((p) => isAdmin || !p.hiddenAt)
            .map((p) => ({
              id: p.id,
              title: p.title,
              url: p.url,
              imageUrl: proofImageUrl(p.id, p.imagePath),
              hidden: p.hiddenAt !== null,
            }));
          return {
            skillId: s.skillId,
            name: s.skill.name,
            area: s.skill.area,
            level: s.level,
            proven: proofs.some((p) => !p.hidden),
            proofs,
          };
        })
      : [];

    return {
      id: u.id,
      firstName: u.firstName,
      lastName: u.lastName,
      role: u.role,
      email: isMe || isAdmin ? u.email : null,
      avatarUrl: full ? avatarUrl({ ...u, profileHiddenAt: null }) : null,
      bio: full ? u.bio : null,
      studyPath: full ? u.studyPath : null,
      studyYear: full ? u.studyYear : null,
      links: full ? u.links : [],
      availability: full ? availability : 'DA_AGGIORNARE',
      availableUntil: full && availability !== 'DA_AGGIORNARE' ? (u.availableUntil?.toISOString() ?? null) : null,
      hoursPerWeek: full ? u.hoursPerWeek : null,
      availabilityPurposes: full ? u.availabilityPurposes : [],
      contributionTypes: full ? u.contributionTypes : [],
      skills,
      counts: full ? { ...counts, skills: skills.length } : { skills: 0, projects: 0, proposals: 0 },
      isMe,
      hidden,
      onboardingDoneAt: isMe ? (u.onboardingDoneAt?.toISOString() ?? null) : null,
    };
  }

  /** Scheda Progetti: progetti di cui è o è stato membro (eliminati esclusi; nascosti solo ad admin e proprietario). */
  async projects(userId: string, viewer: Viewer): Promise<ProfileProjectDto[]> {
    await this.ensureVisible(userId, viewer);
    const rows = await this.prisma.projectMember.findMany({
      where: { userId, project: this.visibleProjects(viewer) },
      select: {
        joinedAt: true,
        leftAt: true,
        role: { select: { title: true } },
        project: { select: { id: true, title: true, status: true, imagePath: true, ownerId: true } },
      },
      orderBy: { joinedAt: 'desc' },
    });
    return rows.map((m) => ({
      id: m.project.id,
      title: m.project.title,
      status: m.project.status,
      imageUrl: m.project.imagePath ? `/api/projects/${m.project.id}/image?v=${fileVersion(m.project.imagePath)}` : null,
      roleTitle: m.role?.title ?? null,
      isOwner: m.project.ownerId === userId && m.leftAt === null,
      current: m.leftAt === null,
      joinedAt: m.joinedAt.toISOString(),
      leftAt: m.leftAt?.toISOString() ?? null,
    }));
  }

  /** Scheda Proposte: progetti creati dalla persona e ancora allo stato di idea. */
  async proposals(userId: string, viewer: Viewer): Promise<ProfileProjectDto[]> {
    await this.ensureVisible(userId, viewer);
    const rows = await this.prisma.project.findMany({
      where: { ownerId: userId, status: 'IDEA', ...this.visibleProjects(viewer) },
      select: { id: true, title: true, status: true, imagePath: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((p) => ({
      id: p.id,
      title: p.title,
      status: p.status,
      imageUrl: p.imagePath ? `/api/projects/${p.id}/image?v=${fileVersion(p.imagePath)}` : null,
      roleTitle: null,
      isOwner: true,
      current: true,
      joinedAt: p.createdAt.toISOString(),
      leftAt: null,
    }));
  }

  /** Avatar per `<img>` (rotta pubblica). Niente avatar per i profili nascosti. */
  async avatar(userId: string): Promise<{ data: Buffer; mime: string }> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { avatarPath: true, profileHiddenAt: true } });
    if (!u?.avatarPath || u.profileHiddenAt) throw userNotFound();
    return this.readImage(u.avatarPath, userNotFound);
  }

  // ─── Scrittura ───

  /** Dati base: nome, cognome, bio, percorso di studio (deve essere attivo), anno e link esterni (si sostituiscono tutti). */
  async update(user: AuthUser, dto: UpdateProfileDto): Promise<ProfileDto> {
    if (dto.studyPathId) await ensureStudyPathActive(this.prisma, dto.studyPathId);
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        ...(dto.firstName !== undefined ? { firstName: dto.firstName } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName } : {}),
        ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
        ...(dto.studyPathId !== undefined ? { studyPathId: dto.studyPathId } : {}),
        ...(dto.studyYear !== undefined ? { studyYear: dto.studyYear } : {}),
        ...(dto.links !== undefined
          ? { links: { deleteMany: {}, create: dto.links.map(({ label, url }, position) => ({ label, url, position })) } }
          : {}),
      },
    });
    return this.profile(user.id, user);
  }

  async setAvatar(user: AuthUser, file: UploadedImage | undefined): Promise<ProfileDto> {
    const type = checkImage(file);
    const old = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { avatarPath: true } });
    const path = await this.storage.save('avatars', file!.buffer, type);
    try {
      await this.prisma.user.update({ where: { id: user.id }, data: { avatarPath: path } });
    } catch (err) {
      await this.storage.remove(path);
      throw err;
    }
    if (old.avatarPath) await this.storage.remove(old.avatarPath);
    return this.profile(user.id, user);
  }

  async removeAvatar(user: AuthUser): Promise<ProfileDto> {
    const old = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { avatarPath: true } });
    if (old.avatarPath) {
      await this.prisma.user.update({ where: { id: user.id }, data: { avatarPath: null } });
      await this.storage.remove(old.avatarPath);
    }
    return this.profile(user.id, user);
  }

  /** RF-07: stato a semaforo, "fino al" (futuro, max 1 anno), ore a settimana, per cosa e tipo di contributo. */
  async setAvailability(user: AuthUser, dto: AvailabilityDto, db: Db = this.prisma): Promise<void> {
    const until = dto.until ?? null;
    if (until) {
      const ms = until.getTime() - Date.now();
      if (ms <= 0) throw apiError(HttpStatus.BAD_REQUEST, 'UNTIL_IN_PAST', 'La data "fino al" deve essere nel futuro');
      if (ms > MAX_UNTIL_MS) throw apiError(HttpStatus.BAD_REQUEST, 'UNTIL_TOO_FAR', 'La data "fino al" è oltre un anno');
    }
    await db.user.update({
      where: { id: user.id },
      data: {
        availability: dto.availability,
        availableUntil: until,
        hoursPerWeek: dto.hoursPerWeek ?? null,
        availabilityPurposes: dto.purposes,
        contributionTypes: dto.contributions ?? [],
      },
    });
  }

  async updateAvailability(user: AuthUser, dto: AvailabilityDto): Promise<ProfileDto> {
    await this.setAvailability(user, dto);
    return this.profile(user.id, user);
  }

  /**
   * Fine dell'onboarding: percorso, competenze scelte (aggiunte o col livello aggiornato, le altre restano),
   * disponibilità facoltativa. Si può rifare da Modifica profilo.
   */
  async completeOnboarding(user: AuthUser, dto: OnboardingDto): Promise<ProfileDto> {
    await this.prisma.$transaction(async (tx) => {
      if (dto.studyPathId) await ensureStudyPathActive(tx, dto.studyPathId);
      const current = await tx.userSkill.findMany({ where: { userId: user.id }, select: { skillId: true } });
      await assertSkillsInCatalog(
        tx,
        dto.skills.map((s) => s.skillId),
        current.map((s) => s.skillId),
      );
      for (const s of dto.skills) {
        await tx.userSkill.upsert({
          where: { userId_skillId: { userId: user.id, skillId: s.skillId } },
          update: { level: s.level },
          create: { userId: user.id, skillId: s.skillId, level: s.level },
        });
      }
      if (dto.availability) await this.setAvailability(user, dto.availability, tx);
      await tx.user.update({
        where: { id: user.id },
        data: {
          onboardingDoneAt: new Date(),
          ...(dto.studyPathId !== undefined ? { studyPathId: dto.studyPathId } : {}),
        },
      });
    });
    return this.profile(user.id, user);
  }

  /** "Salta": l'onboarding non si ripropone ai login successivi (si può fare da Modifica profilo). */
  async skipOnboarding(user: AuthUser): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: user.id, onboardingDoneAt: null },
      data: { onboardingDoneAt: new Date() },
    });
  }

  // ─── Interni ───

  private async ensureVisible(userId: string, viewer: Viewer): Promise<void> {
    const u = await this.prisma.user.findUnique({ where: { id: userId }, select: { status: true, profileHiddenAt: true } });
    const isAdmin = viewer.role === 'ADMIN';
    const isMe = userId === viewer.id;
    if (!u || (!isAdmin && !isMe && u.status !== 'ATTIVO' && u.status !== 'SOSPESO')) throw userNotFound();
    // Profilo nascosto: per gli altri le schede sono vuote.
    if (u.profileHiddenAt && !isAdmin && !isMe) throw userNotFound();
  }

  private visibleProjects(viewer: Viewer): Prisma.ProjectWhereInput {
    if (viewer.role === 'ADMIN') return { deletedAt: null };
    return { deletedAt: null, OR: [{ hiddenAt: null }, { ownerId: viewer.id }] };
  }

  private async counts(userId: string, viewer: Viewer) {
    const [projects, proposals] = await Promise.all([
      this.prisma.projectMember.count({ where: { userId, project: this.visibleProjects(viewer) } }),
      this.prisma.project.count({ where: { ownerId: userId, status: 'IDEA', ...this.visibleProjects(viewer) } }),
    ]);
    return { projects, proposals };
  }

  async readImage(path: string, notFound: () => Error): Promise<{ data: Buffer; mime: string }> {
    const ext = path.split('.').pop() as keyof typeof MIME_TYPES;
    const data = await this.storage.read(path).catch(() => {
      throw notFound();
    });
    return { data, mime: MIME_TYPES[ext] ?? 'application/octet-stream' };
  }
}

export async function ensureStudyPathActive(db: Db, id: string): Promise<void> {
  const found = await db.studyPath.count({ where: { id, active: true } });
  if (!found) throw apiError(HttpStatus.BAD_REQUEST, 'STUDY_PATH_NOT_AVAILABLE', 'Percorso di studio non disponibile');
}

/** Competenze del catalogo utilizzabili; quelle già nel profilo restano valide anche se disattivate dopo. */
export async function assertSkillsInCatalog(db: Db, skillIds: string[], alreadyMine: string[] = []): Promise<void> {
  const toCheck = [...new Set(skillIds)].filter((id) => !alreadyMine.includes(id));
  if (toCheck.length === 0) return;
  const found = await db.skill.count({
    where: { id: { in: toCheck }, status: 'APPROVATA', active: true, area: { active: true } },
  });
  if (found !== toCheck.length) {
    throw apiError(HttpStatus.BAD_REQUEST, 'SKILL_NOT_AVAILABLE', 'Una delle competenze scelte non è nel catalogo');
  }
}
