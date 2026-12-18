import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Equals, IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { PasswordRules } from '../password.rules.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const normalizeEmail = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class RegisterDto {
  @ApiProperty({ example: 'Giulia' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  firstName: string;

  @ApiProperty({ example: 'Rossi' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  lastName: string;

  @ApiProperty({ example: 'giulia.rossi@studenti.itsincom.it', description: 'Email di un dominio ammesso' })
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(254)
  email: string;

  // Regola comune a registrazione, cambio e reset della password (auth/password.rules.ts).
  @PasswordRules()
  password: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Percorso di studio (facoltativo)' })
  @IsOptional()
  @IsUUID()
  studyPathId?: string;

  @ApiProperty({ enum: [true], description: "Informativa sulla privacy accettata: senza, l'account non si crea (RN-05)" })
  @Equals(true, { message: 'PRIVACY_NOT_ACCEPTED' })
  acceptPrivacy: boolean;
}

export class RegisterResponseDto {
  @ApiProperty({ example: 'giulia.rossi@studenti.itsincom.it' })
  email: string;

  @ApiProperty({ enum: ['IN_ATTESA'], example: 'IN_ATTESA' })
  status: 'IN_ATTESA';
}
