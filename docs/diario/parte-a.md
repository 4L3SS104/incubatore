# Diario di lavoro · Parte A (Testi)

Questo file racconta passo per passo cosa facciamo nella **colonna A** del piano (`docs/rf/README.md`, "Ordine consigliato"), perché lo facciamo e cosa bisogna saper spiegare. Lo aggiorniamo a ogni passo, insieme ai commit.

La parte B (Russo) ha la sua colonna: RF-01, RF-05, RF-08, RF-09, RF-12, RF-15, RF-16 e l'extra chat.

## Cosa fa la Parte A

| Fase | Requisiti | Stato |
|---|---|---|
| 1 | **RF-04** login, logout, password + guard dei ruoli; layout generale (`AppLayout`) | in corso |
| 2 | RF-02 approvazione account, RF-03 gestione utenti | da fare |
| 3 | RF-06 profilo, RF-07 disponibilità | da fare |
| 4 | RF-10 candidature, RF-11 inviti | da fare |
| 5 | RF-13 ricerca persone, RF-14 ricerca progetti e ruoli | da fare |
| 6 | Test E2E e correzioni | da fare |

Ogni RF viene fatto completo (backend + frontend) da chi lo prende: una PR contiene la funzione intera (ADR-001) e all'esposizione ognuno sa spiegare il suo RF dall'inizio alla fine.

## Come lavoriamo

- **Un branch per ogni RF**, partito da `develop` aggiornato (es. `feat/rf-04-login`). Non un branch per ogni piccola cosa.
- **Dentro il branch, un commit per ogni passo piccolo**, in italiano: `test(rf-04): …`, `feat(rf-04): …`, `docs: …`.
- **TDD sempre**, a giri piccoli:
  1. **Rosso**: scriviamo prima il test, lo lanciamo e deve fallire. Commit `test(...)`.
  2. **Verde**: scriviamo il codice minimo che lo fa passare. Commit `feat(...)`.
  3. **Refactor**: sistemiamo il codice tenendo i test verdi (solo se serve).
- Prima di ogni commit: test, lint e typecheck verdi (tranne il commit "rosso", che contiene apposta un test che fallisce).
- Alla fine dell'RF: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`, poi **PR verso `develop`**, revisione di Russo, CI verde. Mai push diretti su `develop` o `main`.
- Se un documento e il codice non sono d'accordo, si decide insieme e si corregge il documento.

## Ambiente locale (solo sul mio PC, non va su git)

- Docker: `docker compose up -d` nella cartella del progetto.
- La porta 8080 è occupata da un altro progetto, quindi il file `docker-compose.override.yml` (ignorato da git tramite `.git/info/exclude`) sposta:
  - il **frontend** su http://localhost:8090 (in `.env` anche `CORS_ORIGIN` e `APP_URL` puntano a 8090);
  - il **database** su `localhost:5433` (la 5432 è occupata da un Postgres installato sul PC), visibile solo dal mio computer.
- `apps/backend/.env`: copia del `.env` con il database su `localhost:5433`, serve a Prisma Studio, `pnpm dev`, `pnpm db:migrate`.
- **Vedere il database**: `cd apps/backend` e `npx prisma studio`, poi http://localhost:5555. Oppure DBeaver/pgAdmin con host `localhost`, porta `5433`, DB e utente `nido`, password `POSTGRES_PASSWORD` del `.env`.
- Se il typecheck dice `Module '@prisma/client' has no exported member 'User'`: il client Prisma non è stato generato. Si risolve con `npx prisma generate` in `apps/backend` (i tipi come `User` vengono creati dallo schema, non sono scritti a mano).

---

## RF-04 · Login, logout e password

Branch: `feat/rf-04-login`. Documento: `docs/rf/RF-04-login-logout-password.md`. ADR: `docs/adr/005-autenticazione-jwt.md`.

### Decisioni prese prima di partire

- **Guard JWT scritta da noi con `JwtService`**, senza Passport. Il documento RF-04 nominava `@nestjs/passport`, ma non è installato: una guard nostra è una sola classe, senza 3 dipendenze in più, ed è più facile da spiegare e testare.
- **Path del cookie di refresh: `/api/auth`**. L'ADR-005 diceva `/api/auth/refresh`, ma così il cookie non arriverebbe al logout, che deve leggerlo per revocare il token nel DB. **Da correggere l'ADR-005 in questa PR.**

### Piano dei giri TDD

1. `validateLogin`: credenziali e stato dell'account. **Fatto.**
2. `issueTokens`: access JWT + refresh token salvato come hash. **Fatto.**
3. `refresh`: rotazione del refresh token, riuso = furto. *In corso.*
4. Logout.
5. Guard: `JwtAuthGuard`, `@Public()`, `@Roles()`, `@CurrentUser()`.
6. Controller e cookie: `login`, `refresh`, `logout`, `me` (test HTTP con supertest).
7. Cambio password.
8. Password dimenticata e reset (serve il `MailModule` di RF-01, parte B: **da coordinare con Russo**).
9. Limite ai tentativi di login (throttler).
10. Frontend: client API, store, guard del router, pagine.

### Giro 1 · `validateLogin` (credenziali e stato dell'account)

Commit: `e52366a` (test rosso), `992d38b` (codice).
File: `apps/backend/src/auth/auth.service.ts` e `auth.service.spec.ts`.

**Cosa fa:** riceve email e password e risponde alla domanda "questa persona può entrare?". Restituisce l'utente oppure lancia un errore HTTP.

| Caso | Risposta |
|---|---|
| Credenziali giuste, account ATTIVO | l'utente |
| Email inesistente | 401 `CREDENZIALI_ERRATE` |
| Password sbagliata | 401 `CREDENZIALI_ERRATE` (stesso errore) |
| Password sbagliata su account sospeso | 401 `CREDENZIALI_ERRATE` (lo stato non si rivela) |
| RIFIUTATO | 403 `ACCOUNT_RIFIUTATO` + motivo |
| SOSPESO | 403 `ACCOUNT_SOSPESO` + motivo |
| Email non verificata | 403 `EMAIL_NON_VERIFICATA` |
| Email verificata, in attesa dell'admin | 403 `ACCOUNT_IN_ATTESA` |

**Da saper spiegare:**
- **Stesso errore per email inesistente e password sbagliata**: altrimenti un attaccante potrebbe scoprire quali email sono registrate.
- **Lo stato si controlla solo dopo la password giusta**: chi non conosce la password non deve sapere che un account è sospeso.
- **Il backend manda un codice, non una frase**: il frontend traduce il codice con `it.json` (regola di `CLAUDE.md`: testi solo lì).
- **401 vs 403**: 401 = "non so chi sei"; 403 = "so chi sei, ma non puoi entrare".
- **Ordine dei controlli**: prima RIFIUTATO e SOSPESO, poi email non verificata, poi IN_ATTESA. Un utente appena registrato è IN_ATTESA e non verificato: la prima cosa che gli manca è verificare l'email.
- **argon2**: nel DB c'è solo l'hash della password. `argon2.verify(hash, password)` calcola l'hash della password inserita e lo confronta. Dall'hash non si torna alla password.
- **`@Injectable()` e dependency injection**: Nest crea il servizio e gli passa `PrismaService` nel costruttore. Per questo nel test possiamo passare un **Prisma finto** (una lista in memoria): il test è veloce e non ha bisogno del database. È questo che lo rende un test **unitario**.
- **`UnauthorizedException` / `ForbiddenException`**: errori di Nest che diventano da soli risposte HTTP 401 / 403; l'oggetto `{ code, reason }` diventa il corpo della risposta.

### Giro 2 · `issueTokens` (access token e refresh token)

Commit: `94c6372` (test rosso), `d84970c` (codice).
File: `auth.service.ts`, `auth.service.spec.ts`, `config/env.ts`.

**Cosa fa:** dopo un login riuscito crea due token.

| Token | Cos'è | Durata | Dove sta |
|---|---|---|---|
| Access | JWT firmato con `JWT_ACCESS_SECRET`, contiene `{ sub: id, role }` | 15 minuti | memoria del frontend, header `Authorization: Bearer` |
| Refresh | 32 byte casuali (`randomBytes`) in `base64url`, non contiene dati | 7 giorni | cookie httpOnly; nel DB (`refresh_tokens`) **solo l'hash** |

**Da saper spiegare:**
- **JWT**: stringa firmata. Il backend la verifica senza leggere il DB: se la firma è valida, nessuno l'ha modificata. `iat` = quando è stato creato, `exp` = quando scade. Dura poco (15 min) così, se rubato, serve per poco tempo.
- **Refresh token**: serve solo a chiedere un nuovo access token quando quello vecchio scade, senza rifare il login.
- **Perché salviamo l'hash e non il token**: se qualcuno ruba una copia del DB, con gli hash non può entrare.
- **Perché HMAC-SHA256 e non argon2 per il refresh token**:
  - argon2 aggiunge un "sale" casuale: lo stesso token darebbe un hash diverso ogni volta, quindi non potremmo cercarlo nel DB con `findUnique({ tokenHash })`;
  - HMAC dà **sempre lo stesso hash** per lo stesso token, e senza `JWT_REFRESH_SECRET` (che sta nel `.env`, non nel DB) non si può ricalcolare;
  - per le **password** resta argon2: sono corte e indovinabili, serve un hash lento con il sale. Un token casuale di 32 byte non si indovina.
- **`APP_CONFIG`** (in `config/env.ts`): chiave con cui Nest passa la configurazione ai servizi (`@Inject(APP_CONFIG)`). Nei test passiamo segreti finti, in produzione quelli del `.env`.

**Test (4):** il JWT contiene id e ruolo e dura 900 secondi; il refresh token è lungo e diverso a ogni chiamata; nel DB finisce solo l'hash, con scadenza a 7 giorni; l'hash cambia se cambia il segreto.

### Giro 3 · `refresh` (rotazione del refresh token)

*In corso.*

---

## Punti aperti

- [ ] Correggere l'ADR-005: path del cookie `/api/auth` (non `/api/auth/refresh`).
- [ ] RF-04 passo 8 (password dimenticata) usa il `MailModule` di RF-01: decidere con Russo chi lo scrive e quando.
- [ ] In sviluppo locale (`pnpm dev`) Mailpit non espone la porta SMTP 1025 sul PC: servirà aggiungerla all'override quando useremo le email.
