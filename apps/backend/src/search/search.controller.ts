import { Controller, Get, Query } from '@nestjs/common';
import { ApiBadRequestResponse, ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import {
  PeoplePageDto,
  PeopleSearchQueryDto,
  ProjectsPageDto,
  ProjectsSearchQueryDto,
  RolesPageDto,
  RolesSearchQueryDto,
} from './dto/search.dto.js';
import { SearchService } from './search.service.js';

/** RF-13 e RF-14: le ricerche di Esplora. Serve il login; valgono per tutti i ruoli. */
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
      'Testo: nome, cognome o competenza. Ordine: più competenze cercate dimostrate, poi disponibilità, poi cognome e nome.',
  })
  @ApiOkResponse({ type: PeoplePageDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Filtri non validi' })
  people(@CurrentUser() user: AuthUser, @Query() query: PeopleSearchQueryDto): Promise<PeoplePageDto> {
    return this.search.people(query, user);
  }

  @Get('projects')
  @ApiOperation({
    summary: 'Ricerca progetti (RF-14)',
    description:
      'Dai più recenti. Senza stato: solo progetti non conclusi. Niente eliminati; i nascosti solo per admin e proprietario. ' +
      'Testo: titolo, descrizione o competenza richiesta da un ruolo.',
  })
  @ApiOkResponse({ type: ProjectsPageDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Filtri non validi' })
  projects(@CurrentUser() user: AuthUser, @Query() query: ProjectsSearchQueryDto): Promise<ProjectsPageDto> {
    return this.search.projects(query, user);
  }

  @Get('roles')
  @ApiOperation({
    summary: 'Ricerca ruoli aperti (RF-14)',
    description:
      'Un risultato per ruolo: solo ruoli APERTI di progetti visibili e non conclusi, dai più recenti. ' +
      'Testo: titolo o descrizione del ruolo, titolo del progetto o competenza. ' +
      '`canApply` e `matchesMe` dipendono da chi guarda (stesse regole della candidatura, RF-10).',
  })
  @ApiOkResponse({ type: RolesPageDto })
  @ApiBadRequestResponse({ type: ApiErrorDto, description: 'Filtri non validi' })
  roles(@CurrentUser() user: AuthUser, @Query() query: RolesSearchQueryDto): Promise<RolesPageDto> {
    return this.search.roles(query, user);
  }
}
