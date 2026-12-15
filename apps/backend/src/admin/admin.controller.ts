import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { ApiErrorDto } from '../common/api-error.js';
import { ApprovalsService } from './approvals.service.js';
import { DashboardService } from './dashboard.service.js';
import {
  AccountDecisionDto,
  BulkApproveDto,
  BulkApproveResultDto,
  PendingUsersDto,
  RejectUserDto,
} from './dto/approvals.dto.js';
import { AdminCountsDto, AdminDashboardDto } from './dto/dashboard.dto.js';

const uuid = new ParseUUIDPipe({ version: '4' });

/** RF-02, area admin: dashboard (AD1) e approvazione degli account (AD2). */
@ApiTags('admin · account')
@ApiBearerAuth()
@ApiForbiddenResponse({ type: ApiErrorDto, description: 'Solo admin' })
@Roles('ADMIN')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly approvals: ApprovalsService,
    private readonly dashboardService: DashboardService,
  ) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Dashboard admin: contatori delle cose in attesa e ultime 10 azioni del log' })
  @ApiOkResponse({ type: AdminDashboardDto })
  dashboard(): Promise<AdminDashboardDto> {
    return this.dashboardService.dashboard();
  }

  @Get('counts')
  @ApiOperation({ summary: 'Contatori delle cose in attesa, per il menu admin' })
  @ApiOkResponse({ type: AdminCountsDto })
  counts(): Promise<AdminCountsDto> {
    return this.dashboardService.counts();
  }

  @Get('pending-users')
  @ApiOperation({ summary: 'Account in attesa di approvazione: verificati e non verificati, dal più vecchio' })
  @ApiOkResponse({ type: PendingUsersDto })
  pendingUsers(): Promise<PendingUsersDto> {
    return this.approvals.listPending();
  }

  @Post('users/bulk-approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Approva più account insieme',
    description: 'Gli account che non si possono approvare vengono saltati e restituiti con il motivo; gli altri vengono approvati.',
  })
  @ApiOkResponse({ type: BulkApproveResultDto })
  bulkApprove(@CurrentUser() admin: AuthUser, @Body() dto: BulkApproveDto): Promise<BulkApproveResultDto> {
    return this.approvals.bulkApprove(admin.id, dto.ids);
  }

  @Post('users/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Approva un account in attesa con l'email verificata; manda l'email di esito" })
  @ApiOkResponse({ type: AccountDecisionDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'USER_NOT_PENDING o EMAIL_NOT_VERIFIED' })
  approve(@CurrentUser() admin: AuthUser, @Param('id', uuid) id: string): Promise<AccountDecisionDto> {
    return this.approvals.approve(admin.id, id);
  }

  @Post('users/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Rifiuta un account in attesa (motivo facoltativo); manda l'email di esito" })
  @ApiOkResponse({ type: AccountDecisionDto })
  @ApiNotFoundResponse({ type: ApiErrorDto, description: 'USER_NOT_FOUND' })
  @ApiConflictResponse({ type: ApiErrorDto, description: 'USER_NOT_PENDING' })
  reject(
    @CurrentUser() admin: AuthUser,
    @Param('id', uuid) id: string,
    @Body() dto: RejectUserDto,
  ): Promise<AccountDecisionDto> {
    return this.approvals.reject(admin.id, id, dto.reason);
  }
}
