import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';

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

  @ApiProperty({ example: 'Prova123!', description: 'Almeno 8 caratteri, con almeno una lettera e un numero' })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  @Matches(/[A-Za-z]/, { message: 'password must contain a letter' })
  @Matches(/\d/, { message: 'password must contain a number' })
  password: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Percorso di studio (facoltativo)' })
  @IsOptional()
  @IsUUID()
  studyPathId?: string;
}

export class RegisterResponseDto {
  @ApiProperty({ example: 'giulia.rossi@studenti.itsincom.it' })
  email: string;

  @ApiProperty({ enum: ['IN_ATTESA'], example: 'IN_ATTESA' })
  status: 'IN_ATTESA';
}
