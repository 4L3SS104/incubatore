import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, MaxLength } from 'class-validator';
import { PasswordRules } from '../password.rules.js';

export class ForgotPasswordDto {
  @ApiProperty({ example: 'giulia.rossi@studenti.itsincom.it' })
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  @MaxLength(254)
  email: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: "Token ricevuto nel link dell'email" })
  @IsString()
  @Length(20, 200)
  token: string;

  @PasswordRules()
  password: string;
}
