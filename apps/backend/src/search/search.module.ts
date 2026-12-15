import { Module } from '@nestjs/common';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';

/** RF-13 ricerca persone (e poi RF-14 ricerca progetti e ruoli). */
@Module({
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
