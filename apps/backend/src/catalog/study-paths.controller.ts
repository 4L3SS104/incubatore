import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator.js';
import { CatalogService } from './catalog.service.js';
import { StudyPathDto } from './dto/study-path.dto.js';

@ApiTags('catalog')
@Controller('study-paths')
export class StudyPathsController {
  constructor(private readonly catalog: CatalogService) {}

  @Public() // serve alla pagina Registrati, prima del login
  @Get()
  @ApiOperation({ summary: 'Percorsi di studio attivi (pubblica, serve alla registrazione)' })
  @ApiOkResponse({ type: StudyPathDto, isArray: true })
  list(): Promise<StudyPathDto[]> {
    return this.catalog.listActiveStudyPaths();
  }
}
