import { HttpStatus, Injectable } from '@nestjs/common';
import type { ProjectStatus } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { detectFileType, IMAGE_TYPES, MIME_TYPES } from '../storage/file-type.js';
import { StorageService } from '../storage/storage.service.js';
import type { CreateProjectDto, UpdateProjectDto } from './dto/project-input.dto.js';
import type { ProjectDetailDto } from './dto/project-output.dto.js';
import { ProjectAccess } from './project-access.js';
import { assertSkillsSelectable, roleSkillsData } from './project-roles.service.js';
import { canTransition, projectConcluded, projectNotFound } from './project-rules.js';
import { ProjectViewService } from './project-view.service.js';
import { RoleSeatsService } from './role-seats.service.js';

/** Copertina: JPG, PNG o WebP fino a 5 MB (ADR-006). */
export const PROJECT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** File caricato con multipart (quello che serve di `Express.Multer.File`). */
export interface UploadedImage {
  buffer: Buffer;
  originalname: string;
  size: number;
}

/**
 * RF-08, ciclo di vita del progetto: crea, modifica, copertina, cambio di stato, eliminazione logica.
 * Chi crea è il proprietario ed è anche membro (riga in project_members con ruolo null).
 */
@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: ProjectAccess,
    private readonly seats: RoleSeatsService,
    private readonly view: ProjectViewService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
  ) {}

  /** Un solo form: progetto e ruoli nella stessa transazione. L'admin non crea progetti. */
  async create(user: AuthUser, dto: CreateProjectDto): Promise<ProjectDetailDto> {
    if (user.role === 'ADMIN') {
      throw apiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', "L'admin non partecipa ai progetti");
    }
    return this.prisma.$transaction(async (tx) => {
      await assertSkillsSelectable(tx, dto.roles.flatMap((r) => r.skills.map((s) => s.skillId)));
      const project = await tx.project.create({
        data: {
          ownerId: user.id,
          title: dto.title,
          description: dto.description,
          members: { create: { userId: user.id } },
        },
      });
      // Dentro una transazione il default now() è uguale per tutte le righe:
      // createdAt a +1 ms per ruolo, così i ruoli restano nell'ordine del form.
      const base = Date.now();
      for (const [i, role] of dto.roles.entries()) {
        await tx.projectRole.create({
          data: {
            projectId: project.id,
            createdAt: new Date(base + i),
            title: role.title,
            description: role.description ?? null,
            seats: role.seats,
            skills: { create: roleSkillsData(role.skills) },
          },
        });
      }
      return this.view.detail(project.id, user, tx);
    });
  }

  /** Titolo e descrizione; non su un progetto CONCLUSO. */
  async update(user: AuthUser, projectId: string, dto: UpdateProjectDto): Promise<ProjectDetailDto> {
    return this.prisma.$transaction(async (tx) => {
      await this.access.ownerEditable(tx, projectId, user.id);
      await tx.project.update({
        where: { id: projectId },
        data: {
          ...(dto.title !== undefined ? { title: dto.title } : {}),
          ...(dto.description !== undefined ? { description: dto.description } : {}),
        },
      });
      return this.view.detail(projectId, user, tx);
    });
  }

  /** Nuova copertina: tipo controllato dal contenuto, non dal nome. La vecchia si cancella dal disco. */
  async setImage(user: AuthUser, projectId: string, file: UploadedImage | undefined): Promise<ProjectDetailDto> {
    if (!file) throw apiError(HttpStatus.BAD_REQUEST, 'IMAGE_REQUIRED', 'Manca il file immagine');
    if (file.size > PROJECT_IMAGE_MAX_BYTES) {
      throw apiError(HttpStatus.PAYLOAD_TOO_LARGE, 'FILE_TOO_LARGE', "L'immagine supera i 5 MB");
    }
    const type = detectFileType(file.buffer, file.originalname);
    if (!type || !IMAGE_TYPES.includes(type)) {
      throw apiError(HttpStatus.BAD_REQUEST, 'FILE_TYPE_NOT_ALLOWED', "L'immagine deve essere JPG, PNG o WebP");
    }

    const old = await this.access.ownerEditable(this.prisma, projectId, user.id);
    const path = await this.storage.save('projects', file.buffer, type);
    try {
      await this.prisma.project.update({ where: { id: projectId }, data: { imagePath: path } });
    } catch (err) {
      await this.storage.remove(path);
      throw err;
    }
    if (old.imagePath) await this.storage.remove(old.imagePath);
    return this.view.detail(projectId, user);
  }

  async removeImage(user: AuthUser, projectId: string): Promise<ProjectDetailDto> {
    const old = await this.access.ownerEditable(this.prisma, projectId, user.id);
    if (old.imagePath) {
      await this.prisma.project.update({ where: { id: projectId }, data: { imagePath: null } });
      await this.storage.remove(old.imagePath);
    }
    return this.view.detail(projectId, user);
  }

  /**
   * Copertina da mostrare in `<img>` (rotta pubblica: il tag img non manda il token).
   * Niente immagine per i progetti eliminati o nascosti dalla moderazione.
   */
  async image(projectId: string): Promise<{ data: Buffer; mime: string }> {
    const project = await this.prisma.project.findFirst({
      where: { id: projectId, deletedAt: null, hiddenAt: null, imagePath: { not: null } },
      select: { imagePath: true },
    });
    if (!project?.imagePath) throw projectNotFound();
    const ext = project.imagePath.split('.').pop() as keyof typeof MIME_TYPES;
    const data = await this.storage.read(project.imagePath).catch(() => {
      throw projectNotFound();
    });
    return { data, mime: MIME_TYPES[ext] ?? 'application/octet-stream' };
  }

  /**
   * APERTO ↔ IN_LAVORAZIONE → CONCLUSO (definitivo).
   * Riga CAMBIO_STATO nello storico, notifica ai membri (non al proprietario).
   * A CONCLUSO: ruoli chiusi e richieste in attesa annullate.
   */
  async changeStatus(user: AuthUser, projectId: string, status: ProjectStatus): Promise<ProjectDetailDto> {
    return this.prisma.$transaction(async (tx) => {
      const project = await this.access.owner(tx, projectId, user.id);
      if (project.status === 'CONCLUSO') throw projectConcluded();
      if (!canTransition(project.status, status)) {
        throw apiError(HttpStatus.CONFLICT, 'INVALID_STATUS_TRANSITION', 'Cambio di stato non permesso');
      }

      const concluded = status === 'CONCLUSO';
      await tx.project.update({
        where: { id: projectId },
        data: { status, ...(concluded ? { concludedAt: new Date() } : {}) },
      });
      await tx.projectLog.create({
        data: { projectId, action: 'CAMBIO_STATO', actorId: user.id, fromStatus: project.status, toStatus: status },
      });

      if (concluded) {
        const roles = await tx.projectRole.findMany({ where: { projectId }, select: { id: true, title: true } });
        await tx.projectRole.updateMany({ where: { projectId }, data: { status: 'CHIUSO' } });
        await this.seats.cancelPending(
          tx,
          roles.map((r) => ({ ...r, project: { id: projectId, title: project.title } })),
          'PROJECT_CONCLUDED',
          { notify: true, actorId: user.id },
        );
      }

      const members = await tx.projectMember.findMany({
        where: { projectId, leftAt: null, userId: { not: project.ownerId } },
        select: { userId: true },
      });
      for (const m of members) {
        await this.notifications.notify(
          {
            recipientId: m.userId,
            type: 'STATO_PROGETTO_CAMBIATO',
            payload: { projectId, projectTitle: project.title, fromStatus: project.status, toStatus: status },
          },
          tx,
        );
      }
      return this.view.detail(projectId, user, tx);
    });
  }

  /**
   * Eliminazione logica, in qualsiasi stato, con motivazione obbligatoria.
   * Richieste in attesa → ANNULLATA; PROGETTO_ELIMINATO (con il motivo) ai membri e a chi aveva
   * richieste in attesa: una notifica sola a testa. Riga ELIMINAZIONE nello storico.
   */
  async remove(user: AuthUser, projectId: string, reason: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const project = await this.access.owner(tx, projectId, user.id);
      await tx.project.update({
        where: { id: projectId },
        data: { deletedAt: new Date(), deletionReason: reason },
      });
      await tx.projectLog.create({ data: { projectId, action: 'ELIMINAZIONE', actorId: user.id, reason } });

      const roles = await tx.projectRole.findMany({ where: { projectId }, select: { id: true, title: true } });
      const { affectedUserIds } = await this.seats.cancelPending(
        tx,
        roles.map((r) => ({ ...r, project: { id: projectId, title: project.title } })),
        'PROJECT_DELETED',
        { notify: false },
      );
      const members = await tx.projectMember.findMany({
        where: { projectId, leftAt: null },
        select: { userId: true },
      });
      const recipients = new Set([...members.map((m) => m.userId), ...affectedUserIds]);
      recipients.delete(project.ownerId);
      for (const recipientId of recipients) {
        await this.notifications.notify(
          { recipientId, type: 'PROGETTO_ELIMINATO', payload: { projectId, projectTitle: project.title, reason } },
          tx,
        );
      }
    });
  }
}
