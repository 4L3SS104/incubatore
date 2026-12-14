import { ApiProperty } from '@nestjs/swagger';
import { AdminAction } from '@prisma/client';

/** Contatori delle cose in attesa: dashboard e menu dell'area admin. */
export class AdminCountsDto {
  @ApiProperty({ example: 2, description: 'Account con email verificata in attesa di approvazione' })
  pendingUsers: number;

  @ApiProperty({ example: 1, description: 'Segnalazioni aperte (RF-16)' })
  openReports: number;

  @ApiProperty({ example: 3, description: 'Competenze proposte in attesa (RF-05)' })
  pendingSkills: number;
}

export class AuditLogAdminDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Segreteria' })
  firstName: string;

  @ApiProperty({ example: 'Nido' })
  lastName: string;
}

export class AuditLogEntryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: AdminAction, example: 'ACCOUNT_APPROVATO' })
  action: AdminAction;

  @ApiProperty({ example: 'user' })
  targetType: string;

  @ApiProperty({ format: 'uuid' })
  targetId: string;

  @ApiProperty({ nullable: true, type: String })
  reason: string | null;

  @ApiProperty({ nullable: true, type: Object, description: "Dati per descrivere l'azione (es. nome ed email dell'utente)" })
  details: unknown;

  @ApiProperty({ example: '2026-12-14T10:00:00.000Z' })
  createdAt: string;

  @ApiProperty({ type: AuditLogAdminDto })
  admin: AuditLogAdminDto;
}

export class AdminDashboardDto {
  @ApiProperty({ type: AdminCountsDto })
  counts: AdminCountsDto;

  @ApiProperty({ type: AuditLogEntryDto, isArray: true, description: 'Ultime 10 azioni del log admin' })
  recentLog: AuditLogEntryDto[];
}
