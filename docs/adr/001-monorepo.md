# ADR-001: Monorepo pnpm con frontend, backend ed E2E

- **Stato:** Accettata
- **Data:** 2026-12-10

## Contesto
Due persone, due settimane, un solo prodotto. Il frontend e il backend cambiano quasi sempre insieme (una pagina nuova ha bisogno di un endpoint nuovo). La consegna richiede un solo repository pubblico e un avvio con un solo `docker compose`.

## Decisione
Un unico repository gestito con **pnpm workspaces**: `apps/frontend`, `apps/backend`, `e2e`. ESLint e TypeScript configurati alla radice, CI unica.

## Alternative considerate
- **Due repository separati:** PR doppie per ogni funzione, versioni da allineare a mano. Scartata.
- **Nx / Turborepo:** utili su progetti grandi, qui aggiungono configurazione senza un vero guadagno.

## Conseguenze
Una PR contiene la funzione intera (API + pagina + test). `pnpm lint`, `pnpm build`, `pnpm test` dalla radice coprono tutto.
