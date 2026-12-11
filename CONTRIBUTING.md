# Come lavoriamo in due su Nido

## Prima volta
1. Clonate il repo e passate su `develop`: `git checkout develop`.
2. Seguite "Sviluppo in locale" nel [README](README.md) (Node 22, pnpm 10, Docker).
3. Leggete [`docs/piano-di-lavoro.md`](docs/piano-di-lavoro.md) e [`docs/rf/README.md`](docs/rf/README.md).

## Prendere un pezzo di lavoro
1. Scegliete un requisito dalla tabella "Ordine consigliato" in `docs/rf/README.md` e ditelo all'altro (così non lavorate sullo stesso file).
2. Create un ramo da `develop` aggiornato:
   ```bash
   git checkout develop && git pull
   git checkout -b feat/rf-10-candidature
   ```
3. Seguite i passi del file `docs/rf/RF-XX-*.md`: backend, test, frontend. Spuntate la lista "Fatto quando".
4. Prima della PR: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.

## Pull request
- Verso **`develop`**. Titolo come i commit: `feat(rf-10): candidature`.
- Nella descrizione: quale RF, cosa avete fatto, come provarlo, cosa manca, se avete usato l'IA.
- **Chi non ha scritto il codice lo rivede** prima del merge (revisione incrociata).
- Si unisce solo con la CI verde. Dopo il merge cancellate il ramo.

## Se toccate lo schema del database
- Modificate `apps/backend/prisma/schema.prisma` e create la migrazione con `pnpm db:migrate` (dategli un nome chiaro).
- Avvisate l'altro: dopo il pull deve rilanciare `pnpm db:migrate`.
- Aggiornate `docs/modello-dati-e-permessi.md` se cambia una regola.

## Conflitti frequenti
- `it.json`: aggiungete le chiavi nel vostro blocco (`auth.*`, `projects.*`…), non riordinate il file.
- `app.module.ts` e `routes.ts`: ognuno aggiunge le sue righe; in caso di conflitto tenete entrambe.

## Lavorare con Claude
- In una sessione di Claude Code nel repo: *"Implementa RF-10 seguendo docs/rf/RF-10-candidature.md, prima il backend con i test"*. Claude legge `CLAUDE.md` da solo.
- In un progetto di claude.ai: caricate il pacchetto `pacchetto-claude.zip` (documenti, file RF e wireframe) come conoscenza del progetto.
- Controllate sempre il codice prima di fare commit: la responsabilità è vostra.
