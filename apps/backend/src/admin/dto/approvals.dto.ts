import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

/** Account in attesa di approvazione (AD2). Date in UTC ISO 8601. */
export class PendingUserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Giulia' })
  firstName: string;

  @ApiProperty({ example: 'Rossi' })
  lastName: string;

  @ApiProperty({ example: 'giulia.rossi@studenti.itsincom.it' })
  email: string;

  @ApiProperty({ example: 'studenti.itsincom.it' })
  domain: string;

  @ApiProperty({ example: 'Web Developer', nullable: true, type: String })
  studyPath: string | null;

  @ApiProperty({ example: '2026-12-11T15:00:00.000Z' })
  createdAt: string;

  @ApiProperty({ example: '2026-12-11T15:05:00.000Z', nullable: true, type: String })
  emailVerifiedAt: string | null;
}

export class PendingUsersDto {
  @ApiProperty({ type: PendingUserDto, isArray: true, description: 'Email verificata: si possono approvare. Dal più vecchio.' })
  verified: PendingUserDto[];

  @ApiProperty({ type: PendingUserDto, isArray: true, description: 'Email non ancora verificata: si possono solo rifiutare.' })
  unverified: PendingUserDto[];
}

export class BulkApproveDto {
  @ApiProperty({ type: String, isArray: true, format: 'uuid', maxItems: 100 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsUUID('4', { each: true })
  ids: string[];
}

export class SkippedUserDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'EMAIL_NOT_VERIFIED', description: 'USER_NOT_FOUND, USER_NOT_PENDING o EMAIL_NOT_VERIFIED' })
  code: string;
}

export class BulkApproveResultDto {
  @ApiProperty({ type: String, isArray: true, format: 'uuid' })
  approved: string[];

  @ApiProperty({ type: SkippedUserDto, isArray: true, description: 'Account non approvati, con il motivo' })
  skipped: SkippedUserDto[];
}

export class RejectUserDto {
  @ApiPropertyOptional({ example: "L'email non corrisponde a uno studente iscritto", description: "Motivo facoltativo, mostrato all'utente al login e nell'email" })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AccountDecisionDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'ATTIVO', enum: ['ATTIVO', 'RIFIUTATO'] })
  status: 'ATTIVO' | 'RIFIUTATO';
}
