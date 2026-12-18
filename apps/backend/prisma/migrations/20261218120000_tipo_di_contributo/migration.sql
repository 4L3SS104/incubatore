-- RF-07: che tipo di contributo offre la persona.
CREATE TYPE "ContributionType" AS ENUM ('SVILUPPO', 'DESIGN', 'CONTENUTI', 'MARKETING', 'ORGANIZZAZIONE', 'CONSULENZA');

ALTER TABLE "users" ADD COLUMN "contributionTypes" "ContributionType"[];
