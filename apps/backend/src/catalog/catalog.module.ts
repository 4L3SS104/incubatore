import { Module } from '@nestjs/common';
import { CatalogService } from './catalog.service.js';
import { StudyPathsController } from './study-paths.controller.js';

@Module({
  controllers: [StudyPathsController],
  providers: [CatalogService],
  exports: [CatalogService],
})
export class CatalogModule {}
