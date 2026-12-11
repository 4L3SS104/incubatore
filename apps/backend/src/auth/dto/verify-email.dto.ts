import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { AccountStatus } from '@prisma/client';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty({ description: "Token ricevuto nel link dell'email" })
  @IsString()
  @Length(20, 200)
  token: string;
}

export class VerifyEmailResponseDto {
  @ApiProperty({ example: '2026-12-11T15:00:00.000Z', description: 'UTC ISO 8601' })
  emailVerifiedAt: string;

  @ApiProperty({ enum: AccountStatus, example: 'IN_ATTESA', description: "Stato dell'account dopo la verifica" })
  status: AccountStatus;
}

export class ResendVerificationDto {
  @ApiProperty({ example: 'giulia.rossi@studenti.itsincom.it' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email: string;
}
