-- RF-08: stati del progetto come nella consegna (idea, in corso, concluso, abbandonato).
-- I progetti già creati tengono il loro stato, con il nome nuovo.
ALTER TYPE "ProjectStatus" RENAME VALUE 'APERTO' TO 'IDEA';
ALTER TYPE "ProjectStatus" RENAME VALUE 'IN_LAVORAZIONE' TO 'IN_CORSO';
ALTER TYPE "ProjectStatus" ADD VALUE 'ABBANDONATO';

-- Le notifiche già inviate hanno lo stato nel payload JSON: va rinominato anche lì.
UPDATE "notifications"
SET "payload" = "payload"
  || CASE "payload"->>'fromStatus' WHEN 'APERTO' THEN '{"fromStatus":"IDEA"}'::jsonb WHEN 'IN_LAVORAZIONE' THEN '{"fromStatus":"IN_CORSO"}'::jsonb ELSE '{}'::jsonb END
  || CASE "payload"->>'toStatus' WHEN 'APERTO' THEN '{"toStatus":"IDEA"}'::jsonb WHEN 'IN_LAVORAZIONE' THEN '{"toStatus":"IN_CORSO"}'::jsonb ELSE '{}'::jsonb END
WHERE "type" = 'STATO_PROGETTO_CAMBIATO';
