import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { PasswordRules } from '../password.rules.js';

export class ChangePasswordDto {
  @ApiProperty({ example: 'Demo123!' })
  // Quella attuale non segue le regole nuove: deve solo coincidere con quella salvata.
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @PasswordRules()
  newPassword: string;
}
