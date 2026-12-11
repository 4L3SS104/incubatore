# ADR-004: PostgreSQL con Prisma

- **Stato:** Accettata
- **Data:** 2026-12-10

## Contesto
Il modello dati è relazionale (utenti, competenze, progetti, ruoli, candidature, inviti, membri, chat, segnalazioni). Vincoli: ID non sequenziali, date in UTC ISO 8601, migrazioni versionate, admin iniziale e dati demo.

## Decisione
- **PostgreSQL 16.**
- **Prisma 6** come ORM: schema in `apps/backend/prisma/schema.prisma`, migrazioni con `prisma migrate`, seed in `prisma/seed.ts`.
- ID **UUID**, date `timestamptz(3)`; l'API restituisce stringhe ISO 8601 in UTC.
- Vincoli che Prisma non esprime (indici unici parziali, `CHECK` sulle segnalazioni, posti ≥ 1) scritti a mano in fondo alla prima migrazione.

## Alternative considerate
- **Drizzle:** più vicino all'SQL ma meno maturo su migrazioni e seed; Prisma ci è più familiare.
- **Prisma 7:** richiede driver adapter e `prisma.config.ts`; per i tempi del progetto restiamo sulla 6, stabile.

## Conseguenze
Il client è tipizzato e generato dallo schema. Ogni cambio di schema passa da una migrazione nuova (`pnpm db:migrate`), mai modificando quelle già applicate.
