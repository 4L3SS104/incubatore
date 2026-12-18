-- RF-06: anno di corso e link esterni (portfolio, GitHub…) nel profilo.
ALTER TABLE "users" ADD COLUMN "studyYear" INTEGER;

CREATE TABLE "profile_links" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "label" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "profile_links_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "profile_links_userId_idx" ON "profile_links"("userId");

ALTER TABLE "profile_links" ADD CONSTRAINT "profile_links_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
