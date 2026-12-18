import { ApiProperty } from '@nestjs/swagger';
import { Availability, ProjectLogAction, ProjectRoleStatus, ProjectStatus, SkillLevel, UserRole } from '@prisma/client';

/** Dati per `UserChip`: nome, tag Docente, pallino di disponibilità. */
export class UserChipDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Giulia' })
  firstName: string;

  @ApiProperty({ example: 'Bianchi' })
  lastName: string;

  @ApiProperty({ enum: UserRole })
  role: UserRole;

  @ApiProperty({ enum: Availability, description: 'Disponibilità effettiva: DA_AGGIORNARE se la data "fino al" è passata' })
  availability: Availability;

  @ApiProperty({ nullable: true, type: String, example: '/api/users/…/avatar?v=…', description: 'null senza avatar o con profilo nascosto' })
  avatarUrl: string | null;
}

export class RoleSkillDto {
  @ApiProperty({ format: 'uuid' })
  skillId: string;

  @ApiProperty({ example: 'Vue' })
  name: string;

  @ApiProperty({ enum: SkillLevel, nullable: true, description: 'null = qualsiasi livello' })
  minLevel: SkillLevel | null;
}

export class ProjectRoleDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'Sviluppatore frontend' })
  title: string;

  @ApiProperty({ nullable: true, type: String })
  description: string | null;

  @ApiProperty({ example: 2, description: 'Posti totali' })
  seats: number;

  @ApiProperty({ example: 1, description: 'Posti occupati dai membri attivi' })
  seatsTaken: number;

  @ApiProperty({ example: 1 })
  seatsFree: number;

  @ApiProperty({ enum: ProjectRoleStatus, description: 'CHIUSO in automatico quando i posti sono tutti occupati' })
  status: ProjectRoleStatus;

  @ApiProperty({ type: RoleSkillDto, isArray: true })
  skills: RoleSkillDto[];

  @ApiProperty({
    description:
      'Le competenze di chi guarda soddisfano tutti i livelli minimi (badge "adatto a te"). ' +
      'Sempre false per ruoli senza competenze, per i membri e per l’admin.',
  })
  matchesMe: boolean;
}

/** Post del feed (Home). */
export class ProjectCardDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ description: 'Descrizione intera: il frontend mostra solo le prime righe' })
  description: string;

  @ApiProperty({ nullable: true, type: String, example: '/api/projects/…/image?v=…' })
  imageUrl: string | null;

  @ApiProperty({ enum: ProjectStatus })
  status: ProjectStatus;

  @ApiProperty({ example: '2026-12-14T09:00:00.000Z' })
  createdAt: string;

  @ApiProperty({ type: UserChipDto })
  owner: UserChipDto;

  @ApiProperty({ description: 'Nascosto dalla moderazione: lo vedono solo admin e proprietario' })
  hidden: boolean;

  @ApiProperty({ type: ProjectRoleDto, isArray: true, description: 'Solo ruoli APERTI con posti liberi' })
  openRoles: ProjectRoleDto[];
}

export class FeedPageDto {
  @ApiProperty({ type: ProjectCardDto, isArray: true })
  items: ProjectCardDto[];

  @ApiProperty({ nullable: true, type: String, description: 'null = non ci sono altri progetti' })
  nextCursor: string | null;
}

export class ProjectMemberDto {
  @ApiProperty({ type: UserChipDto })
  user: UserChipDto;

  @ApiProperty({ nullable: true, type: String, description: 'Titolo del ruolo; null per il proprietario fondatore' })
  roleTitle: string | null;

  @ApiProperty({ nullable: true, type: String, format: 'uuid' })
  roleId: string | null;

  @ApiProperty()
  isOwner: boolean;

  @ApiProperty({ example: '2026-12-14T09:00:00.000Z' })
  joinedAt: string;
}

/** Cosa può fare chi guarda: il backend lo calcola, il frontend mostra solo i pulsanti giusti. */
export class ProjectPermissionsDto {
  @ApiProperty({ description: 'Proprietario e progetto non concluso né abbandonato' })
  canEdit: boolean;

  @ApiProperty()
  canChangeStatus: boolean;

  @ApiProperty({ description: 'Aggiungere, modificare, chiudere e riaprire ruoli e posti' })
  canManageRoles: boolean;

  @ApiProperty()
  canDelete: boolean;

  @ApiProperty({ description: 'Scheda Storico: membri attivi, proprietario, admin' })
  canViewLog: boolean;

  @ApiProperty({ description: 'Scheda Candidature: solo il proprietario' })
  canViewApplications: boolean;

  @ApiProperty({ description: 'Può candidarsi ai ruoli APERTI (non membro, non admin, progetto non concluso)' })
  canApply: boolean;

  @ApiProperty({ description: 'Membro attivo che non è il proprietario' })
  canLeave: boolean;

  @ApiProperty({ description: 'Non è un suo contenuto e non è admin' })
  canReport: boolean;

  @ApiProperty({ description: 'Admin: nascondi / ripristina' })
  canModerate: boolean;
}

export class MyApplicationDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  roleId: string;
}

export class ProjectDetailDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty()
  description: string;

  @ApiProperty({ nullable: true, type: String })
  imageUrl: string | null;

  @ApiProperty({ enum: ProjectStatus })
  status: ProjectStatus;

  @ApiProperty()
  createdAt: string;

  @ApiProperty()
  updatedAt: string;

  @ApiProperty({ nullable: true, type: String })
  concludedAt: string | null;

  @ApiProperty()
  hidden: boolean;

  @ApiProperty({ nullable: true, type: String, description: 'Solo l’admin vede i progetti eliminati' })
  deletedAt: string | null;

  @ApiProperty({ nullable: true, type: String })
  deletionReason: string | null;

  @ApiProperty({ type: UserChipDto })
  owner: UserChipDto;

  @ApiProperty({ type: ProjectRoleDto, isArray: true })
  roles: ProjectRoleDto[];

  @ApiProperty({
    type: ProjectMemberDto,
    isArray: true,
    description: 'Membri attivi. Il proprietario è anche membro (riga in project_members, ruolo null se fondatore).',
  })
  members: ProjectMemberDto[];

  @ApiProperty({ type: ProjectPermissionsDto })
  permissions: ProjectPermissionsDto;

  @ApiProperty({
    type: MyApplicationDto,
    isArray: true,
    description: 'Le candidature in attesa di chi guarda su questo progetto ("Candidatura inviata · Ritira")',
  })
  myApplications: MyApplicationDto[];

  @ApiProperty({ description: 'Candidature in attesa (solo per il proprietario, altrimenti 0): badge della scheda Candidature' })
  pendingApplications: number;
}

export class ProjectLogEntryDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ enum: ProjectLogAction })
  action: ProjectLogAction;

  @ApiProperty({ type: UserChipDto })
  actor: UserChipDto;

  @ApiProperty({ type: UserChipDto, nullable: true })
  targetUser: UserChipDto | null;

  @ApiProperty({ nullable: true, type: String })
  roleTitle: string | null;

  @ApiProperty({ nullable: true, type: String })
  reason: string | null;

  @ApiProperty({ enum: ProjectStatus, nullable: true })
  fromStatus: ProjectStatus | null;

  @ApiProperty({ enum: ProjectStatus, nullable: true })
  toStatus: ProjectStatus | null;

  @ApiProperty({ nullable: true, type: Number })
  oldSeats: number | null;

  @ApiProperty({ nullable: true, type: Number })
  newSeats: number | null;

  @ApiProperty()
  createdAt: string;
}
