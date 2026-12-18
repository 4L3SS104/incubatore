import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEmail, IsEnum, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { AdminUserDto } from './management.dto.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateUserDto {
  @ApiProperty({ example: 'Giulia' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'NAME_REQUIRED' })
  @MaxLength(80)
  firstName: string;

  @ApiProperty({ example: 'Rossi' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'NAME_REQUIRED' })
  @MaxLength(80)
  lastName: string;

  @ApiProperty({ example: 'giulia.rossi@studenti.itsincom.it', description: 'Email di un dominio ammesso' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'EMAIL_INVALID' })
  @MaxLength(254)
  email: string;

  @ApiProperty({ enum: UserRole })
  @IsEnum(UserRole, { message: 'ROLE_REQUIRED' })
  role: UserRole;
}

export class PasswordLinkDto {
  @ApiProperty({
    example: 'https://nido.example/reimposta-password?token=…',
    description: 'Link monouso da consegnare alla persona. Si vede solo in questa risposta',
  })
  url: string;

  @ApiProperty({ example: '2026-12-19T15:00:00.000Z', description: 'Scadenza, UTC ISO 8601 (24 ore)' })
  expiresAt: string;
}

export class CreatedAccountDto {
  @ApiProperty({ type: AdminUserDto })
  user: AdminUserDto;

  @ApiProperty({ type: PasswordLinkDto })
  passwordLink: PasswordLinkDto;
}
