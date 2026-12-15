import { Module } from '@nestjs/common';
import { MembersController } from './members.controller.js';
import { MembersService } from './members.service.js';
import { ProjectAccess } from './project-access.js';
import { ProjectRolesController } from './project-roles.controller.js';
import { ProjectRolesService } from './project-roles.service.js';
import { ProjectViewService } from './project-view.service.js';
import { ProjectsController } from './projects.controller.js';
import { ProjectsService } from './projects.service.js';
import { RoleSeatsService } from './role-seats.service.js';

/**
 * RF-08 progetti e RF-09 ruoli. Esporta `ProjectAccess` e `RoleSeatsService`
 * per candidature e inviti (RF-10/11) e gestione membri (RF-12).
 */
@Module({
  controllers: [ProjectsController, ProjectRolesController, MembersController],
  providers: [MembersService, ProjectAccess, ProjectViewService, ProjectsService, ProjectRolesService, RoleSeatsService],
  exports: [ProjectAccess, ProjectViewService, RoleSeatsService],
})
export class ProjectsModule {}
