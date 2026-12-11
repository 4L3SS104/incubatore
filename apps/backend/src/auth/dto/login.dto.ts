import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'studente@studenti.itsincom.it' })
  // Spazi e maiuscole non contano: "Mario@ITS.it " e "mario@its.it" sono la stessa email.
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Demo123!' })
  @IsString()
  @IsNotEmpty()
  password: string;
}

export class AccessTokenDto {
  @ApiProperty({ description: 'JWT da mandare nell\'header `Authorization: Bearer`, valido 15 minuti' })
  accessToken: string;
}
