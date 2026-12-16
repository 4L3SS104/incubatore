import { Module } from '@nestjs/common';
import { AdminModule } from '../admin/admin.module.js';
import { AdminModerationController, AdminReportsController, ReportsController } from './reports.controller.js';
import { ReportsAdminService } from './reports-admin.service.js';
import { ReportsService } from './reports.service.js';

/** RF-16 segnalazioni e moderazione. Usa la sospensione di RF-03 (`AdminModule`). */
@Module({
  imports: [AdminModule],
  controllers: [ReportsController, AdminReportsController, AdminModerationController],
  providers: [ReportsService, ReportsAdminService],
})
export class ReportsModule {}
