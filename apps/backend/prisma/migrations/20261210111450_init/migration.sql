-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('STUDENTE', 'DOCENTE', 'ADMIN');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('IN_ATTESA', 'ATTIVO', 'RIFIUTATO', 'SOSPESO');

-- CreateEnum
CREATE TYPE "Availability" AS ENUM ('DISPONIBILE', 'POCO_DISPONIBILE', 'NON_DISPONIBILE', 'DA_AGGIORNARE');

-- CreateEnum
CREATE TYPE "AvailabilityPurpose" AS ENUM ('SCOLASTICI', 'PERSONALI', 'STARTUP');

-- CreateEnum
CREATE TYPE "SkillLevel" AS ENUM ('BASE', 'INTERMEDIO', 'AVANZATO');

-- CreateEnum
CREATE TYPE "SkillStatus" AS ENUM ('PROPOSTA', 'APPROVATA', 'RIFIUTATA');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('APERTO', 'IN_LAVORAZIONE', 'CONCLUSO');

-- CreateEnum
CREATE TYPE "ProjectRoleStatus" AS ENUM ('APERTO', 'CHIUSO');

-- CreateEnum
CREATE TYPE "RequestStatus" AS ENUM ('IN_ATTESA', 'ACCETTATA', 'RIFIUTATA', 'RITIRATA', 'SCADUTA', 'ANNULLATA');

-- CreateEnum
CREATE TYPE "ProjectLogAction" AS ENUM ('INGRESSO', 'RIMOZIONE', 'USCITA', 'PASSAGGIO_PROPRIETA', 'CAMBIO_STATO', 'POSTI_MODIFICATI', 'ELIMINAZIONE');

-- CreateEnum
CREATE TYPE "AuthTokenType" AS ENUM ('VERIFICA_EMAIL', 'RESET_PASSWORD');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('CANDIDATURA_RICEVUTA', 'CANDIDATURA_ACCETTATA', 'CANDIDATURA_RIFIUTATA', 'INVITO_RICEVUTO', 'INVITO_ACCETTATO', 'INVITO_RIFIUTATO', 'MEMBRO_RIMOSSO', 'MEMBRO_USCITO', 'PROPRIETA_PASSATA', 'STATO_PROGETTO_CAMBIATO', 'PROGETTO_ELIMINATO', 'ACCOUNT_APPROVATO', 'ACCOUNT_RIFIUTATO', 'COMPETENZA_APPROVATA', 'COMPETENZA_RIFIUTATA');

-- CreateEnum
CREATE TYPE "ReportTarget" AS ENUM ('PROGETTO', 'PROFILO', 'PROVA', 'MESSAGGIO');

-- CreateEnum
CREATE TYPE "AttachmentKind" AS ENUM ('IMMAGINE', 'FILE');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('APERTA', 'ARCHIVIATA', 'CONTENUTO_NASCOSTO', 'AUTORE_SOSPESO');

-- CreateEnum
CREATE TYPE "AdminAction" AS ENUM ('ACCOUNT_APPROVATO', 'ACCOUNT_RIFIUTATO', 'RUOLO_CAMBIATO', 'ACCOUNT_SOSPESO', 'ACCOUNT_RIATTIVATO', 'DOMINIO_MODIFICATO', 'CATALOGO_MODIFICATO', 'COMPETENZA_APPROVATA', 'COMPETENZA_RIFIUTATA', 'SEGNALAZIONE_GESTITA', 'CONTENUTO_NASCOSTO', 'CONTENUTO_RIPRISTINATO');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'STUDENTE',
    "status" "AccountStatus" NOT NULL DEFAULT 'IN_ATTESA',
    "statusReason" TEXT,
    "emailVerifiedAt" TIMESTAMPTZ(3),
    "bio" TEXT,
    "avatarPath" TEXT,
    "studyPathId" UUID,
    "onboardingDoneAt" TIMESTAMPTZ(3),
    "availability" "Availability" NOT NULL DEFAULT 'DA_AGGIORNARE',
    "availableUntil" TIMESTAMPTZ(3),
    "hoursPerWeek" INTEGER,
    "availabilityPurposes" "AvailabilityPurpose"[],
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "allowed_email_domains" (
    "id" UUID NOT NULL,
    "domain" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "allowed_email_domains_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "revokedAt" TIMESTAMPTZ(3),
    "replacedById" UUID,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_tokens" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "type" "AuthTokenType" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "usedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "study_paths" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "study_paths_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skill_areas" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "skill_areas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skills" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "areaId" UUID NOT NULL,
    "status" "SkillStatus" NOT NULL DEFAULT 'APPROVATA',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "proposedById" UUID,
    "reviewedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_skills" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "skillId" UUID NOT NULL,
    "level" "SkillLevel" NOT NULL,

    CONSTRAINT "user_skills_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skill_proofs" (
    "id" UUID NOT NULL,
    "userSkillId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "imagePath" TEXT,
    "hiddenAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "skill_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "imagePath" TEXT,
    "status" "ProjectStatus" NOT NULL DEFAULT 'APERTO',
    "hiddenAt" TIMESTAMPTZ(3),
    "deletedAt" TIMESTAMPTZ(3),
    "deletionReason" TEXT,
    "concludedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_roles" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "seats" INTEGER NOT NULL DEFAULT 1,
    "status" "ProjectRoleStatus" NOT NULL DEFAULT 'APERTO',
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_role_skills" (
    "roleId" UUID NOT NULL,
    "skillId" UUID NOT NULL,
    "minLevel" "SkillLevel",

    CONSTRAINT "project_role_skills_pkey" PRIMARY KEY ("roleId","skillId")
);

-- CreateTable
CREATE TABLE "project_members" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "roleId" UUID,
    "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "leftAt" TIMESTAMPTZ(3),

    CONSTRAINT "project_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_logs" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "action" "ProjectLogAction" NOT NULL,
    "actorId" UUID NOT NULL,
    "targetUserId" UUID,
    "reason" TEXT,
    "fromStatus" "ProjectStatus",
    "toStatus" "ProjectStatus",
    "oldSeats" INTEGER,
    "newSeats" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "applicantId" UUID NOT NULL,
    "message" TEXT NOT NULL,
    "status" "RequestStatus" NOT NULL DEFAULT 'IN_ATTESA',
    "responseMessage" TEXT,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "respondedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "invitations" (
    "id" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "inviterId" UUID NOT NULL,
    "inviteeId" UUID NOT NULL,
    "message" TEXT,
    "status" "RequestStatus" NOT NULL DEFAULT 'IN_ATTESA',
    "responseMessage" TEXT,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "respondedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "recipientId" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "payload" JSONB NOT NULL,
    "readAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversations" (
    "id" UUID NOT NULL,
    "directKey" TEXT NOT NULL,
    "lastMessageAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conversation_participants" (
    "conversationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "joinedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReadAt" TIMESTAMPTZ(3),
    "mutedAt" TIMESTAMPTZ(3),
    "archivedAt" TIMESTAMPTZ(3),

    CONSTRAINT "conversation_participants_pkey" PRIMARY KEY ("conversationId","userId")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" UUID NOT NULL,
    "conversationId" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "body" TEXT,
    "editedAt" TIMESTAMPTZ(3),
    "deletedAt" TIMESTAMPTZ(3),
    "hiddenAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_attachments" (
    "id" UUID NOT NULL,
    "messageId" UUID NOT NULL,
    "kind" "AttachmentKind" NOT NULL,
    "path" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" UUID NOT NULL,
    "reporterId" UUID NOT NULL,
    "targetType" "ReportTarget" NOT NULL,
    "projectId" UUID,
    "reportedUserId" UUID,
    "proofId" UUID,
    "messageId" UUID,
    "reason" TEXT NOT NULL,
    "status" "ReportStatus" NOT NULL DEFAULT 'APERTA',
    "handledById" UUID,
    "handledAt" TIMESTAMPTZ(3),
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_logs" (
    "id" UUID NOT NULL,
    "adminId" UUID NOT NULL,
    "action" "AdminAction" NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" UUID NOT NULL,
    "reason" TEXT,
    "details" JSONB,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_status_idx" ON "users"("status");

-- CreateIndex
CREATE UNIQUE INDEX "allowed_email_domains_domain_key" ON "allowed_email_domains"("domain");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "refresh_tokens_userId_idx" ON "refresh_tokens"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "auth_tokens_tokenHash_key" ON "auth_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "auth_tokens_userId_type_idx" ON "auth_tokens"("userId", "type");

-- CreateIndex
CREATE UNIQUE INDEX "study_paths_name_key" ON "study_paths"("name");

-- CreateIndex
CREATE UNIQUE INDEX "skill_areas_name_key" ON "skill_areas"("name");

-- CreateIndex
CREATE UNIQUE INDEX "skills_name_key" ON "skills"("name");

-- CreateIndex
CREATE INDEX "skills_areaId_idx" ON "skills"("areaId");

-- CreateIndex
CREATE INDEX "user_skills_skillId_level_idx" ON "user_skills"("skillId", "level");

-- CreateIndex
CREATE UNIQUE INDEX "user_skills_userId_skillId_key" ON "user_skills"("userId", "skillId");

-- CreateIndex
CREATE INDEX "projects_status_createdAt_idx" ON "projects"("status", "createdAt");

-- CreateIndex
CREATE INDEX "project_roles_projectId_status_idx" ON "project_roles"("projectId", "status");

-- CreateIndex
CREATE INDEX "project_role_skills_skillId_idx" ON "project_role_skills"("skillId");

-- CreateIndex
CREATE INDEX "project_members_projectId_leftAt_idx" ON "project_members"("projectId", "leftAt");

-- CreateIndex
CREATE INDEX "project_members_userId_idx" ON "project_members"("userId");

-- CreateIndex
CREATE INDEX "project_logs_projectId_createdAt_idx" ON "project_logs"("projectId", "createdAt");

-- CreateIndex
CREATE INDEX "applications_applicantId_status_idx" ON "applications"("applicantId", "status");

-- CreateIndex
CREATE INDEX "applications_roleId_status_idx" ON "applications"("roleId", "status");

-- CreateIndex
CREATE INDEX "invitations_inviteeId_status_idx" ON "invitations"("inviteeId", "status");

-- CreateIndex
CREATE INDEX "invitations_inviterId_status_idx" ON "invitations"("inviterId", "status");

-- CreateIndex
CREATE INDEX "invitations_roleId_status_idx" ON "invitations"("roleId", "status");

-- CreateIndex
CREATE INDEX "notifications_recipientId_readAt_createdAt_idx" ON "notifications"("recipientId", "readAt", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "conversations_directKey_key" ON "conversations"("directKey");

-- CreateIndex
CREATE INDEX "conversations_lastMessageAt_idx" ON "conversations"("lastMessageAt");

-- CreateIndex
CREATE INDEX "conversation_participants_userId_idx" ON "conversation_participants"("userId");

-- CreateIndex
CREATE INDEX "messages_conversationId_createdAt_idx" ON "messages"("conversationId", "createdAt");

-- CreateIndex
CREATE INDEX "message_attachments_messageId_idx" ON "message_attachments"("messageId");

-- CreateIndex
CREATE INDEX "reports_status_createdAt_idx" ON "reports"("status", "createdAt");

-- CreateIndex
CREATE INDEX "admin_audit_logs_targetType_targetId_idx" ON "admin_audit_logs"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "admin_audit_logs_createdAt_idx" ON "admin_audit_logs"("createdAt");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_studyPathId_fkey" FOREIGN KEY ("studyPathId") REFERENCES "study_paths"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skills" ADD CONSTRAINT "skills_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "skill_areas"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skills" ADD CONSTRAINT "skills_proposedById_fkey" FOREIGN KEY ("proposedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_skills" ADD CONSTRAINT "user_skills_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_skills" ADD CONSTRAINT "user_skills_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_proofs" ADD CONSTRAINT "skill_proofs_userSkillId_fkey" FOREIGN KEY ("userSkillId") REFERENCES "user_skills"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_roles" ADD CONSTRAINT "project_roles_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_role_skills" ADD CONSTRAINT "project_role_skills_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "project_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_role_skills" ADD CONSTRAINT "project_role_skills_skillId_fkey" FOREIGN KEY ("skillId") REFERENCES "skills"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "project_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_logs" ADD CONSTRAINT "project_logs_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_logs" ADD CONSTRAINT "project_logs_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_logs" ADD CONSTRAINT "project_logs_targetUserId_fkey" FOREIGN KEY ("targetUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "project_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "project_roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_inviterId_fkey" FOREIGN KEY ("inviterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitations" ADD CONSTRAINT "invitations_inviteeId_fkey" FOREIGN KEY ("inviteeId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipientId_fkey" FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conversation_participants" ADD CONSTRAINT "conversation_participants_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_attachments" ADD CONSTRAINT "message_attachments_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reporterId_fkey" FOREIGN KEY ("reporterId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_reportedUserId_fkey" FOREIGN KEY ("reportedUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "skill_proofs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "messages"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_handledById_fkey" FOREIGN KEY ("handledById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─── Vincoli scritti a mano (Prisma non li esprime) ───────────────────

-- Un solo membro attivo per persona e progetto
CREATE UNIQUE INDEX "project_members_active_unique" ON "project_members" ("projectId", "userId") WHERE "leftAt" IS NULL;

-- Una sola candidatura in attesa per persona e ruolo
CREATE UNIQUE INDEX "applications_pending_unique" ON "applications" ("roleId", "applicantId") WHERE "status" = 'IN_ATTESA';

-- Niente inviti doppi in attesa per persona e ruolo
CREATE UNIQUE INDEX "invitations_pending_unique" ON "invitations" ("roleId", "inviteeId") WHERE "status" = 'IN_ATTESA';

-- Posti di un ruolo sempre positivi
ALTER TABLE "project_roles" ADD CONSTRAINT "project_roles_seats_positive" CHECK ("seats" >= 1);

-- Una segnalazione punta a un solo contenuto, coerente con targetType
ALTER TABLE "reports" ADD CONSTRAINT "reports_single_target" CHECK (
  ("targetType" = 'PROGETTO'  AND "projectId" IS NOT NULL AND "reportedUserId" IS NULL AND "proofId" IS NULL AND "messageId" IS NULL) OR
  ("targetType" = 'PROFILO'   AND "projectId" IS NULL AND "reportedUserId" IS NOT NULL AND "proofId" IS NULL AND "messageId" IS NULL) OR
  ("targetType" = 'PROVA'     AND "projectId" IS NULL AND "reportedUserId" IS NULL AND "proofId" IS NOT NULL AND "messageId" IS NULL) OR
  ("targetType" = 'MESSAGGIO' AND "projectId" IS NULL AND "reportedUserId" IS NULL AND "proofId" IS NULL AND "messageId" IS NOT NULL)
);
