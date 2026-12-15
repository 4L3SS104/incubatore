-- AlterTable
ALTER TABLE "reports" ADD COLUMN     "details" TEXT;

-- RF-16: una sola segnalazione APERTA per contenuto e persona (indici unici parziali, uno per tipo di contenuto).
CREATE UNIQUE INDEX "reports_open_project_key" ON "reports"("reporterId", "projectId") WHERE "status" = 'APERTA' AND "projectId" IS NOT NULL;
CREATE UNIQUE INDEX "reports_open_profile_key" ON "reports"("reporterId", "reportedUserId") WHERE "status" = 'APERTA' AND "reportedUserId" IS NOT NULL;
CREATE UNIQUE INDEX "reports_open_proof_key" ON "reports"("reporterId", "proofId") WHERE "status" = 'APERTA' AND "proofId" IS NOT NULL;
CREATE UNIQUE INDEX "reports_open_message_key" ON "reports"("reporterId", "messageId") WHERE "status" = 'APERTA' AND "messageId" IS NOT NULL;
