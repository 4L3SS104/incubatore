import { Module } from '@nestjs/common';
import { CatalogService } from './catalog.service.js';
import { SkillsController } from './skills.controller.js';
import { StudyPathsController } from './study-paths.controller.js';

@Module({
  controllers: [StudyPathsController, SkillsController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
