import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AccountStatus, AdminAction, UserRole } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsISO8601, IsOptional, IsString, IsUUID, Max, Min, MaxLength } from 'class-validator';
import { AuditLogEntryDto } from './dashboard.dto.js';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Paginazione lato server: pagina da 1, al massimo 100 righe. */
export class PageQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}

// ─── AD3 · Utenti ───

export class AdminUsersQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: UserRole })
  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @ApiPropertyOptional({ enum: AccountStatus })
  @IsOptional()
  @IsEnum(AccountStatus)
  status?: AccountStatus;

  @ApiPropertyOptional({ description: 'Nome, cognome o email (anche "nome cognome")', maxLength: 100 })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class AdminUserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Giulia' })
  firstName: string;

  @ApiProperty({ example: 'Bianchi' })
  lastName: string;

  @ApiProperty({ example: 'giulia.bianchi@studenti.itsincom.it' })
  email: string;

  @ApiProperty({ enum: UserRole })
  role: UserRole;

  @ApiProperty({ enum: AccountStatus })
  status: AccountStatus;

  @ApiProperty({ nullable: true, type: String, description: 'Motivo della sospensione o del rifiuto' })
  statusReason: string | null;

  @ApiProperty({ nullable: true, type: String })
  avatarUrl: string | null;

  @ApiProperty({ example: '2026-12-11T15:00:00.000Z' })
  createdAt: string;
}

export class AdminUsersPageDto {
  @ApiProperty({ type: AdminUserDto, isArray: true })
  items: AdminUserDto[];

  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  pageSize: number;

  @ApiProperty({ example: 1, description: 'Admin attivi: con uno solo, non si può declassare né sospendere' })
  activeAdmins: number;
}

export class ChangeRoleDto {
  @ApiProperty({ enum: UserRole })
  @IsEnum(UserRole, { message: 'ROLE_REQUIRED' })
  role: UserRole;
}

// ─── AD4 · Domini ───

export class DomainDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'studenti.itsincom.it' })
  domain: string;

  @ApiProperty()
  active: boolean;

  @ApiProperty({ example: 12, description: 'Utenti registrati con questo dominio' })
  users: number;

  @ApiProperty({ example: '2026-12-11T15:00:00.000Z' })
  createdAt: string;
}

export class CreateDomainDto {
  @ApiProperty({ example: 'studenti.itsincom.it', description: "Senza '@', in minuscolo" })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase().replace(/^@/, '') : value))
  @IsString({ message: 'DOMAIN_INVALID' })
  @MaxLength(253, { message: 'DOMAIN_INVALID' })
  domain: string = '';
}

export class UpdateDomainDto {
  @ApiProperty()
  @IsBoolean({ message: 'ACTIVE_REQUIRED' })
  active: boolean;
}

// ─── AD7 · Log admin ───

export class AuditLogQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID('4')
  adminId?: string;

  @ApiPropertyOptional({ enum: AdminAction })
  @IsOptional()
  @IsEnum(AdminAction)
  action?: AdminAction;

  @ApiPropertyOptional({ example: '2026-12-01T00:00:00.000Z', description: 'Da (compreso), UTC ISO 8601' })
  @IsOptional()
  @IsISO8601()
  from?: string;

  @ApiPropertyOptional({ example: '2026-12-14T23:59:59.999Z', description: 'Fino a (compreso), UTC ISO 8601' })
  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class AuditLogPageDto {
  @ApiProperty({ type: AuditLogEntryDto, isArray: true })
  items: AuditLogEntryDto[];

  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  pageSize: number;
}
