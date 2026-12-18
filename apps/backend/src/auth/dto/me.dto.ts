import { ApiProperty } from '@nestjs/swagger';
import { AccountStatus, UserRole } from '@prisma/client';

/** Risposta di `GET /auth/me` (solo per la documentazione OpenAPI). */
export class MeDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'studente@studenti.itsincom.it' })
  email: string;

  @ApiProperty({ example: 'Mario' })
  firstName: string;

  @ApiProperty({ example: 'Rossi' })
  lastName: string;

  @ApiProperty({ enum: UserRole })
  role: UserRole;

  @ApiProperty({ enum: AccountStatus })
  status: AccountStatus;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Data in UTC ISO 8601; `null` = onboarding da fare (primo accesso)',
  })
  onboardingDoneAt: Date | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '/api/users/…/avatar?v=…',
    description: 'null senza avatar o con profilo nascosto dalla moderazione',
  })
  avatarUrl: string | null;
}
