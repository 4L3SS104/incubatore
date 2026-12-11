-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'CANDIDATURA_SCADUTA';
ALTER TYPE "NotificationType" ADD VALUE 'CANDIDATURA_ANNULLATA';
ALTER TYPE "NotificationType" ADD VALUE 'INVITO_SCADUTO';
ALTER TYPE "NotificationType" ADD VALUE 'INVITO_ANNULLATO';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "profileHiddenAt" TIMESTAMPTZ(3);

