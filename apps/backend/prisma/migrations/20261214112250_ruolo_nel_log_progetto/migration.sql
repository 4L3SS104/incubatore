-- AlterTable
ALTER TABLE "project_logs" ADD COLUMN     "roleId" UUID;

-- AddForeignKey
ALTER TABLE "project_logs" ADD CONSTRAINT "project_logs_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "project_roles"("id") ON DELETE SET NULL ON UPDATE CASCADE;
