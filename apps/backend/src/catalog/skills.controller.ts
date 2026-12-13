import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CatalogService } from './catalog.service.js';
import { ListSkillsQueryDto, SkillAreaDto, SkillDto } from './dto/skill.dto.js';

@ApiTags('catalog')
@ApiBearerAuth()
@Controller()
export class SkillsController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('skill-areas')
  @ApiOperation({ summary: 'Aree di competenza attive (RF-05)' })
  @ApiOkResponse({ type: SkillAreaDto, isArray: true })
  listAreas(): Promise<SkillAreaDto[]> {
    return this.catalog.listActiveSkillAreas();
  }

  @Get('skills')
  @ApiOperation({
    summary: 'Competenze del catalogo che si possono scegliere (RF-05)',
    description: 'Solo approvate, attive e di aree attive. Filtri facoltativi per area e testo.',
  })
  @ApiOkResponse({ type: SkillDto, isArray: true })
  listSkills(@Query() query: ListSkillsQueryDto): Promise<SkillDto[]> {
    return this.catalog.listSelectableSkills(query);
  }
}
