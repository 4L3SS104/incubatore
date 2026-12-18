-- Eliminare una prova segnalata falliva: ON DELETE SET NULL lasciava la segnalazione senza oggetto,
-- vietato dal vincolo reports_single_target. Ora le segnalazioni sulla prova si eliminano con lei
-- (le decisioni già prese dagli admin restano in admin_audit_logs).
ALTER TABLE "reports" DROP CONSTRAINT "reports_proofId_fkey";
ALTER TABLE "reports" ADD CONSTRAINT "reports_proofId_fkey" FOREIGN KEY ("proofId") REFERENCES "skill_proofs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
