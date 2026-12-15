import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import { PeoplePageDto, PeopleSearchQueryDto } from './dto/search.dto.js';
import { SearchService } from './search.service.js';

/** RF-13 (e poi RF-14): le ricerche di Esplora. Serve il login; valgono per tutti i ruoli. */
@ApiTags('search')
@ApiBearerAuth()
@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get('people')
  @ApiOperation({
    summary: 'Ricerca persone per competenze, livello e disponibilità (RF-13)',
    description:
      'Esclusi admin, account non attivi e profili nascosti (questi ultimi li vede solo l’admin). ' +
      'Ordine: più competenze cercate dimostrate, poi disponibilità, poi cognome e nome.',
  })
  @ApiOkResponse({ type: PeoplePageDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Filtri non validi' })
  people(@CurrentUser() user: AuthUser, @Query() query: PeopleSearchQueryDto): Promise<PeoplePageDto> {
    return this.search.people(query, user);
  }
}
