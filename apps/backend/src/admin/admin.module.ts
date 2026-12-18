import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module.js';
import { AccountsService } from './accounts.service.js';
import { AdminController } from './admin.controller.js';
import { ApprovalsService } from './approvals.service.js';
import { AuditLogQueryService } from './audit-log-query.service.js';
import { DashboardService } from './dashboard.service.js';
import { DomainsService } from './domains.service.js';
import { AdminAuditLogController, AdminDomainsController, AdminUsersController } from './management.controller.js';
import { AdminUsersService } from './users.service.js';

/**
 * Area admin: approvazioni e dashboard (RF-02), utenti, domini e log (RF-03).
 * AuditLogService, NotificationsService e MailService sono globali.
 */
@Module({
  // RoleSeatsService: eliminando un account si liberano i posti nei team.
  imports: [ProjectsModule],
  controllers: [AdminController, AdminUsersController, AdminDomainsController, AdminAuditLogController],
  providers: [AccountsService, ApprovalsService, DashboardService, AdminUsersService, DomainsService, AuditLogQueryService],
  // La sospensione serve anche alla moderazione (RF-16, "Sospendi autore").
  exports: [AdminUsersService],
})
export class AdminModule {}
