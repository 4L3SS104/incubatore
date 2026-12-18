import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { PasswordRules } from '../password.rules.js';

export class ForgotPasswordDto {
  @ApiProperty({ example: 'giulia.rossi@studenti.itsincom.it' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: "Token del link ricevuto per email o da un admin" })
  @IsString()
  @Length(20, 200)
  token: string;

  @PasswordRules()
  password: string;

  @ApiPropertyOptional({ description: "Informativa accettata: serve solo a chi non l'ha ancora fatto (account creato da un admin)" })
  @IsOptional()
  @IsBoolean()
  acceptPrivacy?: boolean;
}
