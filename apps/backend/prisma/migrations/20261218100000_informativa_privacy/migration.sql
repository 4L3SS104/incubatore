-- RN-05: quando la persona ha accettato l'informativa sulla privacy.
-- NULL per gli account creati prima di questa versione, dal seed o da un admin.
ALTER TABLE "users" ADD COLUMN "privacyAcceptedAt" TIMESTAMPTZ(3);
