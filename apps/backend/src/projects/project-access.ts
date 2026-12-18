import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma, Project } from '@prisma/client';
import type { AuthUser } from '../auth/decorators/current-user.decorator.js';
import { apiError } from '../common/api-error.js';
import { isFinished, notOwner, projectConcluded, projectNotFound } from './project-rules.js';

type Db = Prisma.TransactionClient;
type Viewer = Pick<AuthUser, 'id' | 'role'>;

/**
 * Policy `ProjectAccess` (modello-dati §5.2, §5.4): chi può vedere o toccare un progetto.
 * Ogni service la chiama dentro la sua transazione, così controllo e modifica vedono gli stessi dati.
 *
 * - eliminato → esiste solo per l'admin (404 per gli altri);
 * - nascosto dalla moderazione → solo admin e proprietario;
 * - azioni di gestione → solo il proprietario, e non su un progetto CONCLUSO o ABBANDONATO.
 */
@Injectable()
export class ProjectAccess {
  /** Il progetto che `viewer` può vedere, altrimenti 404 (non diciamo che esiste). */
  async visible(db: Db, projectId: string, viewer: Viewer): Promise<Project> {
    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project || !ProjectAccess.canSee(project, viewer)) throw projectNotFound();
    return project;
  }

  static canSee(project: Pick<Project, 'ownerId' | 'deletedAt' | 'hiddenAt'>, viewer: Viewer): boolean {
    if (viewer.role === 'ADMIN') return true;
    if (project.deletedAt) return false;
    return !project.hiddenAt || project.ownerId === viewer.id;
  }

  /** Il proprietario sul suo progetto non eliminato (anche se concluso: si può eliminare). */
  async owner(db: Db, projectId: string, userId: string): Promise<Project> {
    const project = await db.project.findUnique({ where: { id: projectId } });
    if (!project || project.deletedAt) throw projectNotFound();
    if (project.ownerId !== userId) throw notOwner();
    return project;
  }

  /** Come `owner`, ma il progetto deve essere modificabile (non CONCLUSO né ABBANDONATO). */
  async ownerEditable(db: Db, projectId: string, userId: string): Promise<Project> {
    const project = await this.owner(db, projectId, userId);
    if (isFinished(project.status)) throw projectConcluded();
    return project;
  }

  /**
   * Membri attivi (proprietario compreso) e admin: per lo Storico.
   * L'admin vede anche i progetti eliminati; gli ex membri no.
   */
  async team(db: Db, projectId: string, viewer: Viewer): Promise<Project> {
    const project = await this.visible(db, projectId, viewer);
    if (viewer.role === 'ADMIN' || project.ownerId === viewer.id) return project;
    const member = await db.projectMember.findFirst({
      where: { projectId, userId: viewer.id, leftAt: null },
      select: { id: true },
    });
    if (!member) {
      throw apiError(HttpStatus.FORBIDDEN, 'FORBIDDEN', 'Lo storico è visibile solo ai membri del progetto');
    }
    return project;
  }
}
