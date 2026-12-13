import { Module } from '@nestjs/common';
import { AdminCatalogController } from './admin-catalog.controller.js';
import { CatalogAdminService } from './catalog-admin.service.js';
import { CatalogService } from './catalog.service.js';
import { SkillProposalsService } from './skill-proposals.service.js';
import { SkillsController } from './skills.controller.js';
import { StudyPathsController } from './study-paths.controller.js';

@Module({
  controllers: [StudyPathsController, SkillsController, AdminCatalogController],
  providers: [CatalogService, CatalogAdminService, SkillProposalsService],
  exports: [CatalogService, CatalogAdminService, SkillProposalsService],
})
export class CatalogModule {}
