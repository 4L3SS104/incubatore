import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller.js';
import { ApprovalsService } from './approvals.service.js';
import { DashboardService } from './dashboard.service.js';

/** Area admin (RF-02; RF-03 aggiungerà utenti, domini e log). AuditLogService, NotificationsService e MailService sono globali. */
@Module({
  controllers: [AdminController],
  providers: [ApprovalsService, DashboardService],
})
export class AdminModule {}
