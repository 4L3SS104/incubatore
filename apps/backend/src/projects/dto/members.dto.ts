import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';
import { RequiredReasonDto } from '../../common/reason.dto.js';
import { ProjectMemberDto } from './project-output.dto.js';

/** RF-12: a chi passa la proprietà (un membro attivo) e perché. */
export class TransferOwnershipDto extends RequiredReasonDto {
  @ApiProperty({ format: 'uuid', description: 'Membro attivo che diventa proprietario' })
  @IsUUID('4', { message: 'USER_REQUIRED' })
  userId: string;
}

/** Un membro del team, attivo o ex (con la data di uscita). */
export class TeamMemberDto extends ProjectMemberDto {
  @ApiProperty({ nullable: true, type: String, example: '2026-12-10T09:00:00.000Z', description: 'null = membro attivo' })
  leftAt: string | null;
}

/** Scheda Team: membri attivi e sezione "Ex membri" con il ruolo avuto. */
export class TeamDto {
  @ApiProperty({ type: TeamMemberDto, isArray: true, description: 'Dal primo entrato' })
  active: TeamMemberDto[];

  @ApiProperty({ type: TeamMemberDto, isArray: true, description: 'Dal più recente a uscire' })
  past: TeamMemberDto[];
}
