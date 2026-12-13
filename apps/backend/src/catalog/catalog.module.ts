import { Module } from '@nestjs/common';
import { CatalogAdminService } from './catalog-admin.service.js';
import { CatalogService } from './catalog.service.js';
import { SkillsController } from './skills.controller.js';
import { StudyPathsController } from './study-paths.controller.js';

@Module({
  controllers: [StudyPathsController, SkillsController],
  providers: [CatalogService, CatalogAdminService],
  exports: [CatalogService, CatalogAdminService],
})
export class CatalogModule {}
