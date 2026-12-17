# Diario di lavoro · Parte A (Testi)

Questo file racconta passo per passo cosa facciamo nella **colonna A** del piano (`docs/rf/README.md`, "Ordine consigliato"), perché lo facciamo e cosa bisogna saper spiegare. Lo aggiorniamo a ogni passo, insieme ai commit.

La parte B (Russo) aveva la sua colonna: RF-01, RF-05, RF-08, RF-09, RF-12, RF-15, RF-16 e l'extra chat.

**Aggiornamento 15/12:** Russo ha fatto quasi tutto il resto (RF-01, 02, 03, 05, 06–11, 15; PR #4–#12). Da qui in avanti **facciamo noi tutto quello che manca**: RF-13, RF-14, RF-12, RF-16 e i test E2E.

## Cosa fa la Parte A

| Fase | Requisiti | Stato |
|---|---|---|
| 1 | **RF-04** login, logout, password + guard dei ruoli; layout generale (`AppLayout`) | fatto (PR #5) |
| 2 | RF-02 approvazione account, RF-03 gestione utenti | fatti da Russo (PR #7, #11) |
| 3 | RF-06 profilo, RF-07 disponibilità | fatti da Russo (PR #9) |
| 4 | RF-10 candidature, RF-11 inviti | fatti da Russo (PR #10) |
| 5 | RF-13 ricerca persone, RF-14 ricerca progetti e ruoli | RF-13 fatto (PR #13), RF-14 fatto (PR da aprire) |
| 6 | Test E2E e correzioni | da fare |
| + | RF-12 gestione membri, RF-16 segnalazioni (erano di Russo) | da fare |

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
- **Sul mio PC il comando `pnpm` dà `CommandNotFound`**: usare `corepack pnpm …` (es. `corepack pnpm add cookie-parser`). Corepack è incluso in Node e scarica la versione di pnpm scritta in `package.json` (`packageManager`).
- Se il typecheck dice `Module '@prisma/client' has no exported member 'User'`: il client Prisma non è stato generato. Si risolve con `npx prisma generate` in `apps/backend` (i tipi come `User` vengono creati dallo schema, non sono scritti a mano).

---

## RF-04 · Login, logout e password

Branch: `feat/rf-04-login` (pubblicato su GitHub l'11/12 con `git push -u origin feat/rf-04-login`; la PR verso `develop` si apre a RF-04 finito). Documento: `docs/rf/RF-04-login-logout-password.md`. ADR: `docs/adr/005-autenticazione-jwt.md`.

### Decisioni prese prima di partire

- **Guard JWT scritta da noi con `JwtService`**, senza Passport. Il documento RF-04 nominava `@nestjs/passport`, ma non è installato: una guard nostra è una sola classe, senza 3 dipendenze in più, ed è più facile da spiegare e testare.
- **Path del cookie di refresh: `/api/auth`**. L'ADR-005 diceva `/api/auth/refresh`, ma così il cookie non arriverebbe al logout, che deve leggerlo per revocare il token nel DB. ADR-005 corretto (commit `7c273b3`).

### Piano dei giri TDD

1. `validateLogin`: credenziali e stato dell'account. **Fatto.**
2. `issueTokens`: access JWT + refresh token salvato come hash. **Fatto.**
3. `refresh`: rotazione del refresh token, riuso = furto. **Fatto.**
4. `logout`: revoca del token della sessione corrente. **Fatto.**
5. Guard, divisa in due:
   - 5a. `JwtAuthGuard` globale + `@Public()` + `@CurrentUser()`. **Fatto.**
   - 5b. `RolesGuard` + `@Roles()`. **Fatto.**
6. Controller e cookie, diviso in tre:
   - 6a. `POST /api/auth/login` + `AuthModule` + guard globali attive. **Fatto.**
   - 6b. `POST /api/auth/refresh` e `POST /api/auth/logout` (leggono il cookie). **Fatto.**
   - 6c. `GET /api/auth/me`. **Fatto.**
7. Cambio password, diviso in due:
   - 7a. Regole condivise della password (`auth/password.rules.ts`). **Fatto.**
   - 7b. `POST /api/auth/change-password`. **Fatto.**
8. *Rimandato finché Russo non ha il `MailModule`.* Password dimenticata e reset (serve il `MailModule` di RF-01, parte B: **da coordinare con Russo**).
9. Limite ai tentativi di login (throttler). **Fatto.**
10. Frontend, diviso in cinque:
    - 10a. Client API (`api/client.ts`). **Fatto.**
    - *(11/12: prima del 10b, allineamento con RF-01 di Russo, vedi sezione dedicata.)*
    - 10b. Store `auth` (login, logout, refresh all'avvio, `me`). *Prossimo.*
    - 10c. Guard del router (ospiti, loggati, ruoli, onboarding, admin → `/admin`).
    - 10d. Pagina di login.
    - 10e. Cambio password in Modifica profilo › Account.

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

Commit: `82251b6` (test rosso), `a95143b` (codice).
File: `auth.service.ts`, `auth.service.spec.ts`.

**Cosa fa:** il frontend manda il refresh token (dal cookie) quando l'access token è scaduto o quando si ricarica la pagina. Il backend:

1. calcola l'hash del token e lo cerca in `refresh_tokens` (insieme all'utente);
2. se non lo trova → 401 `REFRESH_NON_VALIDO`;
3. se il token **era già stato ruotato** (`replacedById` pieno) → è un **riuso**: revoca **tutte** le sessioni dell'utente e risponde 401;
4. se è revocato (logout), scaduto, o l'utente non è più ATTIVO → 401;
5. altrimenti crea una coppia nuova e segna il vecchio come revocato, con `replacedById` = id del nuovo.

**Da saper spiegare:**
- **Rotazione**: ogni refresh token si usa **una volta sola**. A ogni uso se ne crea uno nuovo e il vecchio viene revocato.
- **Perché il riuso vuol dire furto**: dopo la rotazione l'utente vero ha il token nuovo. Se qualcuno presenta quello vecchio, esiste una copia in mani sbagliate. Non sappiamo chi dei due è il ladro, quindi chiudiamo **tutte** le sessioni: il ladro resta fuori, l'utente vero rifà il login.
- **Logout ≠ furto**: un token revocato dal logout ha `revokedAt` ma **non** `replacedById`. In quel caso rifiutiamo solo quel token e le altre sessioni (es. il telefono) restano aperte. È per questo che nello schema c'è il campo `replacedById`.
- **Utente sospeso**: se l'admin sospende l'account, al prossimo refresh la sessione si chiude. Insieme alla guard (giro 5) la sospensione ha effetto subito.
- **Un solo codice di errore** (`REFRESH_NON_VALIDO`) per tutti i casi: il frontend fa sempre la stessa cosa, cioè manda al login. Più dettagli aiuterebbero solo un attaccante.
- **Refactor dentro il giro**: la creazione dei token è passata in un metodo privato `createTokens`, che restituisce anche l'id del refresh token salvato. Serve alla rotazione per riempire `replacedById`. `issueTokens` ora lo usa e i suoi test sono rimasti verdi.

**Limite noto (da dire se chiedono):** se due schede del browser fanno il refresh nello stesso istante con lo stesso token, la seconda sembra un riuso e chiude tutte le sessioni. Per una demo di scuola è accettabile; la soluzione sarebbe un piccolo periodo di tolleranza dopo la rotazione.

**Test (6):** rotazione riuscita; token sconosciuto; token scaduto; riuso di un token ruotato (tutte le sessioni revocate); token revocato dal logout (le altre sessioni restano); utente sospeso dopo il login.

### Giro 4 · `logout`

Commit: `d59fe03` (test rosso), `64b9f35` (codice).
File: `auth.service.ts`, `auth.service.spec.ts`.

**Cosa fa:** riceve il refresh token della sessione (dal cookie) e lo revoca: `revokedAt` = adesso, `replacedById` resta vuoto. L'access token non si può "spegnere" (è un JWT, vive da solo), ma dura al massimo 15 minuti e il frontend lo butta via subito dalla memoria.

**Da saper spiegare:**
- **Solo la sessione corrente**: chi esce dal PC resta dentro dal telefono. Per chiudere tutte le sessioni c'è `revokeAllSessions` (riuso del token, e più avanti cambio/reset della password).
- **Il logout riesce sempre**: con un token sconosciuto, già revocato o senza cookie non lancia errori. Dal punto di vista dell'utente il risultato è comunque "sono uscito"; un errore lo confonderebbe e basta.
- **`updateMany` invece di `update`**: `update` lancia un errore se non trova il record; `updateMany` con il filtro `revokedAt: null` aggiorna 0 o 1 righe senza errori, e non riscrive la data di un token già revocato.
- **Perché senza `replacedById`**: così il giro 3 distingue un logout (token rifiutato e basta) da un furto (tutte le sessioni chiuse).

**Test (3):** dopo il logout il refresh con quel token dà 401; le altre sessioni restano valide; token sconosciuto, già revocato o assente non dà errori e non cambia la data della prima revoca.

### Giro 5a · `JwtAuthGuard`, `@Public()`, `@CurrentUser()`

Commit: `1dffeae` (test rosso), `6f2b047` (codice).
File: `auth/jwt-auth.guard.ts`, `auth/decorators/public.decorator.ts`, `auth/decorators/current-user.decorator.ts`, `auth/jwt-auth.guard.spec.ts`.

**Cosa fa:**
- **`JwtAuthGuard`**: una *guard* è una classe che Nest esegue **prima** del metodo del controller e che decide se la richiesta può passare (`true`) o no (errore). Questa guard:
  1. se la rotta ha `@Public()` → lascia passare;
  2. legge l'header `Authorization: Bearer <token>`; se manca → 401 `NON_AUTENTICATO`;
  3. verifica firma e scadenza del JWT con `JWT_ACCESS_SECRET`; se non va → 401;
  4. cerca l'utente nel DB; se non esiste o non è ATTIVO → 401;
  5. mette in `request.user` solo `{ id, email, role }`.
- **`@Public()`**: un decoratore che attacca un'etichetta (metadato `isPublic`) alla rotta. La guard la legge con il `Reflector`.
- **`@CurrentUser()`**: un decoratore per i parametri dei metodi: `metodo(@CurrentUser() user)` riceve l'utente che la guard ha messo nella richiesta.

**Da saper spiegare:**
- **Guard globale = "chiuso di default"**: la registreremo per tutta l'app (giro 6, con `APP_GUARD`). Se qualcuno scrive una rotta nuova e dimentica di proteggerla, è protetta lo stesso. Per aprirla bisogna scrivere `@Public()` apposta. È il contrario, più sicuro, di "aperto di default". Corrisponde alla regola "app chiusa" del progetto.
- **Perché leggiamo il DB a ogni richiesta** anche se il JWT basterebbe da solo: l'ADR-005 chiede che la **sospensione abbia effetto subito**. Senza il controllo nel DB, un utente sospeso resterebbe dentro fino alla scadenza del token (15 min). Per lo stesso motivo il **ruolo** si prende dal DB: se l'admin cambia il ruolo, vale subito.
- **`request.user` senza `passwordHash`**: nella richiesta mettiamo solo i dati che servono ai permessi. Così non può succedere che un controller restituisca per sbaglio l'hash della password.
- **Un solo codice `NON_AUTENTICATO`** per tutti i casi: il frontend, su un 401, prova una volta il refresh; se fallisce manda al login.
- **Test HTTP**: qui il test crea una piccola app Nest con un controller finto (`ProvaController`, esiste solo nel test) e fa richieste vere con **supertest**. Così proviamo guard e decoratori insieme, come funzioneranno davvero.

**Test (7):** rotta pubblica senza token → 200; rotta protetta senza token → 401; token firmato con un altro segreto → 401; token scaduto → 401; token valido → `@CurrentUser()` dà id, email, ruolo e niente hash; utente sospeso con token ancora valido → 401; ruolo cambiato nel DB → vale subito.

**Nota per il giro 6:** quando registriamo la guard globale, la rotta `/api/health` dovrà avere `@Public()`, altrimenti Docker e la CI riceverebbero 401.

### Giro 5b · `RolesGuard` e `@Roles()`

Commit: `3a1847a` (test rosso), `3e3da27` (codice).
File: `auth/roles.guard.ts`, `auth/decorators/roles.decorator.ts`, `auth/roles.guard.spec.ts`.

**Cosa fa:**
- **`@Roles('ADMIN')`** su un metodo o su un intero controller: etichetta la rotta con i ruoli ammessi.
- **`RolesGuard`** legge l'etichetta: se c'è e il ruolo di `request.user` non è tra quelli → 403 `PERMESSO_NEGATO`. Se l'etichetta non c'è, lascia passare.

**Da saper spiegare:**
- **Due guard, due domande**: `JwtAuthGuard` risponde a "chi sei?" (**autenticazione**, errore 401); `RolesGuard` risponde a "cosa puoi fare?" (**autorizzazione**, errore 403). Girano in quest'ordine: senza token si riceve 401, non 403.
- **Senza `@Roles` basta il login**: quasi tutte le rotte sono per qualsiasi utente loggato; solo l'area admin usa `@Roles('ADMIN')`.
- **Docente = Studente**: non c'è nessun caso speciale. Il ruolo DOCENTE è solo un tag; nessuna rotta usa `@Roles('DOCENTE')`.
- **`@Roles` sul controller**: tutta l'area admin (RF-02, RF-03, RF-05, RF-16) potrà avere un solo `@Roles('ADMIN')` sulla classe, invece di ripeterlo su ogni metodo.
- **I permessi sui progetti** (proprietario, membro) non sono ruoli: li controllerà la policy `ProjectAccess` negli RF dei progetti (parte B e RF-10/11).
- **Il ruolo usato è quello del DB**: lo mette `JwtAuthGuard` in `request.user` (giro 5a), quindi un cambio di ruolo vale subito.

**Test (6):** admin → 200; studente → 403 `PERMESSO_NEGATO`; docente → 403; rotta senza `@Roles` → 200 per studente e docente; `@Roles` sul controller vale per tutti i metodi; senza token → 401.

### Dipendenza nuova · `cookie-parser`

Commit: `f97c612`.

Express sa **scrivere** un cookie (`res.cookie(...)`) ma non sa **leggere** quelli in arrivo: il browser li manda tutti in un unico header di testo (`Cookie: tema=scuro; refresh_token=Xk3...; altro=1`). `cookie-parser` trasforma quella stringa nell'oggetto `req.cookies`.

Scelta: libreria standard (indicata dalla documentazione di NestJS) invece di una funzione scritta a mano. Gestisce già i casi scomodi (spazi, caratteri codificati, cookie malformati); il nostro tempo va sugli RF. Costo: una dipendenza in più.

### Giro 6a · `POST /api/auth/login`, `AuthModule`, guard globali

Commit: `ccf64dd` (test rosso), `1880616` (codice).
File nuovi: `auth/auth.controller.ts`, `auth/auth.module.ts`, `auth/dto/login.dto.ts`, `config/app-config.module.ts`, `auth/auth.controller.spec.ts`.
File cambiati: `app.module.ts`, `setup.ts` (cookie-parser), `health/health.controller.ts` (`@Public()`), `test/health.e2e.spec.ts`.

**Cosa fa:**
- **`LoginDto`**: descrive il body accettato (`email`, `password`). Con `class-validator` l'email deve essere un'email valida e la password non vuota; con `@Transform` l'email viene ripulita da spazi e messa in minuscolo. Campi in più (es. `role: 'ADMIN'`) → 400, grazie a `forbidNonWhitelisted` in `setup.ts`.
- **`AuthController.login`**: `@Public()`; chiama `validateLogin` e `issueTokens`, mette il refresh token nel cookie e restituisce `{ accessToken }`. Il controller è "sottile": la logica sta nel service (regola di `CLAUDE.md`).
- **Il cookie `refresh_token`**:

  | Opzione | Valore | Perché |
  |---|---|---|
  | `httpOnly` | sì | il JavaScript della pagina non può leggerlo: un attacco XSS non lo ruba |
  | `secure` | sì | viaggia solo su HTTPS (i browser fanno eccezione per `http://localhost`) |
  | `sameSite` | `strict` | il browser non lo manda se la richiesta parte da un altro sito (protegge da CSRF) |
  | `path` | `/api/auth` | il browser lo manda solo alle rotte di auth, non a tutta l'API |
  | `maxAge` | 7 giorni | come la scadenza nel DB |

- **`AuthModule`**: mette insieme controller, service e le **due guard globali** (`APP_GUARD`), registrate in ordine: prima `JwtAuthGuard`, poi `RolesGuard`. Da questo commit **tutta l'API è chiusa di default**.
- **`AppConfigModule`**: modulo `@Global()` che fornisce `APP_CONFIG` (letto da `loadConfig()`) a tutti i moduli.
- **`/api/health` con `@Public()`**: Docker e la CI la chiamano senza login. Il test di health ora attiva la guard globale: prima della modifica dava **401** (l'abbiamo visto nel test rosso), dopo dà 200.

**Da saper spiegare:**
- **Perché l'access token nel body e il refresh nel cookie**: l'access token serve al JavaScript per metterlo nell'header `Authorization`, quindi deve poterlo leggere; lo teniamo solo in memoria (store Pinia). Il refresh token invece non serve al JavaScript: lo manda il browser da solo, e con `httpOnly` nessuno script può rubarlo.
- **`@Res({ passthrough: true })`**: ci dà l'oggetto `Response` di Express per scrivere il cookie, ma lascia a Nest il compito di mandare la risposta (il valore restituito diventa il JSON).
- **`@HttpCode(200)`**: in Nest una `POST` risponde 201 ("creato") di default; il login non crea una risorsa, quindi 200.
- **Test del controller con un `AuthService` finto**: la logica è già provata in `auth.service.spec.ts`. Qui controlliamo solo il lavoro del controller (validazione, cookie, risposta). Ogni test prova una cosa sola.
- **Swagger**: `@ApiTags`, `@ApiOperation` e le risposte con i codici di errore documentano la rotta su `/api/docs` (regola OpenAPI di `CLAUDE.md`).

**Prova dal vivo (Docker):** `POST /api/auth/login` con `Admin@itsincom.it` (maiuscola apposta) e `Admin123!` → 200, cookie `refresh_token` con `HttpOnly; Secure; SameSite=Strict; Path=/api/auth; Max-Age=604800`, e nella tabella `refresh_tokens` una riga con l'hash. Con la password sbagliata → `{"code":"CREDENZIALI_ERRATE"}`.

**Test (6 + 1):** login giusto → 200 con solo l'access token; cookie con tutte le opzioni; email ripulita; email non valida o password mancante → 400 senza chiamare il servizio; campi in più → 400; errori del servizio passano così come sono e senza cookie. In più: health resta aperta con la guard globale.

### Giro 6b · `POST /api/auth/refresh` e `POST /api/auth/logout`

Commit: `212730d` (test rosso), `aaff4bf` (codice), `f820ecc` (refactor).
File: `auth/auth.controller.ts`, `auth/auth.controller.spec.ts`.

**Cosa fa:**
- **`POST /api/auth/refresh`**: legge `req.cookies.refresh_token` (grazie a `cookie-parser`).
  - Senza cookie → 401 `REFRESH_NON_VALIDO`, senza nemmeno chiamare il servizio.
  - Con il cookie → `auth.refresh` (giro 3) → 200 con il nuovo access token nel body e il **nuovo** refresh token nel cookie (rotazione).
  - Se il servizio rifiuta il token → 401 e il controller **cancella il cookie**, così il browser smette di rimandare un token morto.
- **`POST /api/auth/logout`**: chiama `auth.logout` (giro 4) con il cookie (anche se manca) e **cancella il cookie**. Risponde sempre **204 No Content**.

**Da saper spiegare:**
- **Perché `@Public()` su refresh e logout**: il refresh serve proprio quando l'access token è scaduto, e uscire deve essere possibile anche con l'access token scaduto. Queste rotte non usano l'access token: usano il cookie.
- **Come si cancella un cookie**: il server non può cancellarlo direttamente nel browser. Manda lo stesso cookie, vuoto e con una scadenza nel passato (`Expires=Thu, 01 Jan 1970`); il browser allora lo butta. Deve avere lo **stesso nome e lo stesso path** (`/api/auth`), altrimenti il browser lo considera un cookie diverso.
- **204 No Content**: "fatto, non ho niente da restituire". Giusto per il logout.
- **`try/catch` con `throw err`**: catturiamo l'errore solo per cancellare il cookie, poi lo rilanciamo così com'è; Nest lo trasforma nella risposta 401.
- **Refactor**: prima, per cancellare il cookie, toglievamo `maxAge` dalle opzioni con un trucco che richiedeva di spegnere una regola di ESLint. Ora ci sono le opzioni base (`refreshCookieBase`, senza durata) usate da `clearCookie`, e `refreshCookieOptions` = base + 7 giorni usate da `cookie`. Test ancora verdi: il comportamento non è cambiato, il codice è più pulito. Questo è il passo **refactor** del TDD.

**Prova dal vivo (Docker), tutto il ciclo dei token:**

| # | Azione | Risultato |
|---|---|---|
| 1 | login admin | 200, cookie con T1 |
| 2 | refresh con T1 | 200, nuovo token T2 diverso da T1 |
| 3 | refresh di nuovo con T1 (simula il furto) | 401 `REFRESH_NON_VALIDO` |
| 4 | refresh con T2 | 401: il riuso ha revocato **tutte** le sessioni |
| 5 | nuovo login (T3), poi logout | 204 e cookie cancellato (`Expires=1970`) |
| 6 | refresh con T3 | 401 |

Nel DB, alla fine: 4 token, 0 attivi, 1 con `replacedById` (T1, ruotato in T2).

Nota pratica: con `curl` su `http://` il cookie `Secure` va passato a mano nell'header `Cookie` (il "cookie jar" di curl non rimanda i cookie Secure su http). Il browser invece fa un'eccezione per `localhost`.

**Test (5):** refresh con cookie → 200, nuovo access token e nuovo cookie; refresh senza cookie → 401 senza chiamare il servizio; refresh rifiutato → 401 e cookie cancellato; logout con cookie → 204, token revocato, cookie cancellato; logout senza cookie → 204 lo stesso.

### Giro 6c · `GET /api/auth/me`

Commit: `a4f6c32` (test rosso), `77639a3` (codice).
File: `auth/auth.service.ts` (`getMe`, tipo `Me`), `auth/auth.controller.ts`, `auth/dto/me.dto.ts`, i due spec.

**Cosa fa:** rotta **protetta** (niente `@Public()`): senza token → 401. Con il token restituisce l'utente loggato:

```json
{ "id": "…", "email": "…", "firstName": "Giulia", "lastName": "Bianchi",
  "role": "STUDENTE", "status": "ATTIVO", "onboardingDoneAt": "2026-12-11T14:46:24.264Z" }
```

Il frontend la chiama dopo il login e quando si ricarica la pagina (dopo il refresh), e decide dove mandare l'utente: `onboardingDoneAt: null` → onboarding (primo accesso), `role: "ADMIN"` → area admin.

**Da saper spiegare:**
- **Controller sottilissimo**: `@CurrentUser()` dà l'id preso dal token (verificato dalla guard), il servizio legge il resto dal DB.
- **Campi copiati uno per uno**: non restituiamo l'oggetto `User` intero. Così `passwordHash` non esce mai, e se domani lo schema avrà un campo nuovo, non finirà nella risposta per sbaglio. Il test lo controlla con `toEqual` (uguaglianza esatta: nessun campo in più).
- **Date in UTC ISO 8601** (vincolo del progetto): Prisma restituisce oggetti `Date`; quando Nest li trasforma in JSON diventano stringhe tipo `2026-12-02T08:30:00.000Z` (la `Z` finale vuol dire UTC). Il test del controller lo verifica.
- **`MeDto`**: classe usata solo da Swagger per documentare la risposta (`type: MeDto`), con `role` e `status` come enum.
- **Utente non trovato → 401**: caso raro (la guard l'ha appena trovato), ma se l'utente sparisse tra un passo e l'altro la risposta resta coerente.

**Prova dal vivo (Docker):** senza token → 401; admin → `role: ADMIN`, `onboardingDoneAt: null`; studentessa demo → `role: STUDENTE`, `onboardingDoneAt` con la data.

**Da ricordare per il frontend:** l'admin ha `onboardingDoneAt: null` ma **non** deve finire nell'onboarding: deve andare in `/admin`. La regola va nella guard del router (`guard.ts`).

**Test (3 + 2):** servizio: risposta con esattamente i 7 campi; `onboardingDoneAt` null se l'onboarding non è fatto; utente non trovato → 401. Controller: senza token → 401; con token → 200 con le date in ISO 8601 UTC.

### Giro 7a · Regole della password

Commit: `7fad8b6` (test rosso), `4fa18ad` (codice).
File: `auth/password.rules.ts`, `auth/password.rules.spec.ts`.

**Decisione (non era scritta nei documenti):** una password nuova deve avere **almeno 8 caratteri, una maiuscola, un numero e un simbolo**, e al massimo 128 caratteri. Scelta da me (Testi) tra tre proposte: solo lunghezza, lettera + numero, oppure questa (la più severa). Le password demo del seed (`Demo123!`, `Admin123!`) la rispettano.

**Cosa fa:** `@PasswordRules()` è un **decoratore composto**: con `applyDecorators` mette insieme in uno solo:
- `ApiProperty` → documentazione Swagger (esempio, lunghezze, descrizione);
- `IsString` → deve essere una stringa;
- `IsStrongPassword` di `class-validator` con le nostre soglie → altrimenti errore `PASSWORD_DEBOLE`;
- `MaxLength(128)` → altrimenti errore `PASSWORD_TROPPO_LUNGA`.

**Da saper spiegare:**
- **Perché un file condiviso**: la stessa regola serve al cambio password (7b), al reset (giro 8) e alla **registrazione di Russo (RF-01)**. Scritta una volta sola, non può succedere che la registrazione accetti una password che il cambio password rifiuta. Nei DTO basta scrivere `@PasswordRules() password: string`.
- **Perché un massimo di 128**: argon2 è lento apposta; una "password" di un megabyte costerebbe molto tempo al server. È un piccolo freno contro chi vuole rallentarlo.
- **Messaggi come codici** (`PASSWORD_DEBOLE`, `PASSWORD_TROPPO_LUNGA`): il frontend li traduce con `it.json`, come per gli errori del login.
- **Il controllo vero è nel backend**: il frontend mostrerà le regole e controllerà mentre scrivi, ma solo per comodità; chi chiama l'API direttamente passa comunque da qui.
- **Come si testa un decoratore**: il test crea una classe finta `ProvaDto` con un solo campo decorato e la valida con `validate` di `class-validator`, la stessa funzione che usa il `ValidationPipe` di Nest.

**Test (7):** accetta le password demo; rifiuta: troppo corta, senza maiuscola, senza numero, senza simbolo, più lunga di 128, non stringa.

### Giro 7b · `POST /api/auth/change-password`

Commit: `cdf75a8` (test rosso), `0ebaa55` (codice).
File: `auth/auth.service.ts` (`changePassword`), `auth/auth.controller.ts`, `auth/dto/change-password.dto.ts`, i due spec.

**Cosa fa:** rotta protetta, body `{ currentPassword, newPassword }`.
1. `ChangePasswordDto` valida: `currentPassword` stringa non vuota; `newPassword` con `@PasswordRules()` (giro 7a).
2. Il servizio controlla la password attuale con argon2: se è sbagliata → **400** `PASSWORD_ATTUALE_ERRATA` e non cambia nulla.
3. Salva il nuovo hash (`argon2.hash`).
4. `revokeAllSessions` → chiude **tutte** le sessioni (giro 3).
5. `issueTokens` → apre una sessione nuova solo per questo dispositivo: nuovo access token nel body, nuovo cookie.

**Da saper spiegare:**
- **Perché chiedere la password attuale** se l'utente è già loggato: se qualcuno trova il PC sbloccato, non può cambiare la password e chiudere fuori il proprietario.
- **Perché chiudere tutte le sessioni**: se la password è stata cambiata perché qualcuno la conosceva, quella persona potrebbe essere già dentro da un altro dispositivo. Chiudendo tutto, resta fuori (lo chiede RF-04).
- **Perché riaprire subito questa sessione**: chi ha cambiato la password sa quella nuova; buttarlo fuori anche da qui sarebbe solo fastidioso.
- **Perché 400 e non 401** per la password attuale sbagliata: per il frontend un 401 vuol dire "sessione scaduta" e lo porterebbe a fare il refresh e poi il login. Qui la sessione è valida: è solo un dato del modulo sbagliato.
- **`currentPassword` non usa `@PasswordRules()`**: la password attuale potrebbe essere stata creata prima delle regole nuove; deve solo coincidere con quella salvata.
- **Due formati di errore 400** (da ricordare per il frontend): gli errori di validazione del DTO arrivano come `{ "message": ["PASSWORD_DEBOLE"], "statusCode": 400, … }`, quelli del servizio come `{ "code": "PASSWORD_ATTUALE_ERRATA" }`. Il client API del frontend dovrà gestire entrambi.

**Prova dal vivo (Docker)** con `studente2@studenti.itsincom.it`, due sessioni aperte (PC e telefono):

| # | Azione | Risultato |
|---|---|---|
| 1 | nuova password `debole` | 400 `["PASSWORD_DEBOLE"]` |
| 2 | password attuale sbagliata | 400 `PASSWORD_ATTUALE_ERRATA` |
| 3 | cambio corretto dal PC | 200, nuovo cookie |
| 4 | refresh dal telefono | 401: sessione chiusa |
| 5 | login con la vecchia password / con la nuova | `CREDENZIALI_ERRATE` / 200 |
| 6 | ripristino a `Demo123!` | 200 (l'account demo resta come prima) |

**Test (3 + 5):** servizio: password attuale sbagliata → 400 e nulla cambia; nuovo hash valido e vecchio no; tutte le sessioni chiuse e una sola nuova attiva. Controller: senza token → 401; nuova password debole → 400 senza chiamare il servizio; password attuale mancante → 400; ok → 200 con nuovo token e cookie, id preso dal token; errore del servizio passa al client.

### Giro 8 · rimandato

Password dimenticata e reset devono **inviare un'email**, e il `MailModule` fa parte di RF-01 (Russo). Decisione: lo facciamo quando il `MailModule` è pronto, per non scrivere lo stesso modulo in due e avere conflitti.

### Giro 9 · Limite ai tentativi di login

Commit: `f6c1f7b` (dipendenza `@nestjs/throttler`), `01af03c` (test rosso), `28f16a6` (codice).
File: `auth/login-throttler.guard.ts`, `auth/login-throttler.guard.spec.ts`, `auth/auth.controller.ts` (`@UseGuards`), `auth/auth.module.ts` (`ThrottlerModule`), `setup.ts` (`trust proxy`), `auth/auth.controller.spec.ts`.

**Regola:** al massimo **5 tentativi di login al minuto per ogni coppia IP + email**. Al sesto → **429** `TROPPI_TENTATIVI`, con l'header `Retry-After: <secondi>` che dice quanto aspettare.

**Cosa fa:**
- **`@nestjs/throttler`**: libreria ufficiale di Nest che conta le richieste in una finestra di tempo e blocca quando si supera il limite.
- **`LoginThrottlerGuard`**: estende la guard della libreria e cambia due cose:
  - `getTracker` → la **chiave** del contatore è `IP|email` (email ripulita da spazi e maiuscole, perché la guard gira **prima** della validazione del DTO);
  - `throwThrottlingException` → l'errore ha il nostro formato `{ code: 'TROPPI_TENTATIVI' }`.
- Applicata **solo al login** con `@UseGuards(LoginThrottlerGuard)`: le altre rotte non sono limitate.
- **`trust proxy`** in `setup.ts`: davanti al backend c'è nginx. Senza questa riga Express vedrebbe come IP di tutti quello di nginx; con `trust proxy = 1` prende l'IP vero dall'header `X-Forwarded-For` che nginx aggiunge.

**Da saper spiegare:**
- **A cosa serve**: chi prova a indovinare una password (attacco "brute force") può fare al massimo 5 prove al minuto invece di migliaia.
- **Perché IP + email** e non uno solo dei due:
  - **solo IP**: a scuola molti escono su Internet con lo stesso IP; 5 studenti che sbagliano bloccherebbero tutti gli altri;
  - **solo email**: chiunque potrebbe bloccare l'account di un altro sbagliando apposta 5 volte con la sua email.
- **Perché `Retry-After` e niente nome al limite**: con un nome (`name: 'login'`) la libreria chiama l'header `Retry-After-login`; senza nome usa lo standard `Retry-After`, che il frontend può leggere per dire "riprova tra 60 secondi". L'abbiamo scoperto perché il test sull'header falliva.
- **Il contatore sta in memoria**: si azzera se il backend riparte, e con più copie del backend ognuna avrebbe il suo. Per un solo server di demo va bene.
- **Conta anche i login riusciti**: 5 login giusti di fila in un minuto bloccano il sesto. Nell'uso normale non succede.
- **Perché il test del controller ha un limite alto (1000)**: quei test fanno molti login di fila con la stessa email. Il limite vero ha il suo spec separato.

**Prova dal vivo (Docker, attraverso nginx):** 5 login sbagliati con `docente@itsincom.it` → 401 `CREDENZIALI_ERRATE`; il sesto → **429** `TROPPI_TENTATIVI` con `Retry-After: 60`; subito dopo, login dell'admin → 200.

**Test (4):** al sesto tentativo 429 con `Retry-After`; altra email dallo stesso IP passa; stessa email da un altro IP passa; maiuscole e spazi non aggirano il limite.

### Giro 10a · Client API del frontend (`apps/frontend/src/api/client.ts`)

Commit: `f7e2e06` (test rosso), `eb14dfe` (codice).
File: `apps/frontend/src/api/client.ts`, `apps/frontend/src/api/client.spec.ts`.

**Cosa fa `api(path, init)`:** è la funzione che tutte le pagine useranno per parlare con il backend.
1. Chiama `/api` + `path` con `fetch`, con `credentials: 'include'` (così il browser manda il cookie del refresh token).
2. Se c'è un access token nello store, aggiunge `Authorization: Bearer …`.
3. Se la risposta è **401** su una rotta normale → chiama **una volta** `auth.refresh()`; se riesce, ripete la richiesta con il token nuovo.
4. Se la risposta non è ok → lancia un **`ApiError`** con `status`, `code`, `codes` e `reason`.

**Cosa abbiamo corretto** (lo scheletro iniziale c'era già, i test hanno trovato 3 problemi):
- **Login sbagliato e refresh**: prima un 401 su `/auth/login` faceva partire il refresh. Ma lì 401 vuol dire "credenziali errate", non "sessione scaduta". Ora su `/auth/login` e `/auth/refresh` il refresh non si prova (`NO_REFRESH_PATHS`).
- **Codici di errore**: prima `ApiError` teneva solo il testo grezzo. Ora legge i **due formati** del backend (vedi giro 7b):
  - errori dei servizi `{ code: 'ACCOUNT_SOSPESO', reason: '…' }` → `code = 'ACCOUNT_SOSPESO'`, `reason = '…'`;
  - errori di validazione `{ message: ['PASSWORD_DEBOLE', …] }` → `codes = ['PASSWORD_DEBOLE', …]`, `code` = il primo.
- **Errori senza JSON**: un 502 di nginx (pagina HTML) → `code = 'ERRORE_SCONOSCIUTO'`; rete assente o server spento (`fetch` fallisce) → `status = 0`, `code = 'RETE_NON_DISPONIBILE'`. Così la pagina può sempre mostrare un messaggio tradotto.

**Da saper spiegare:**
- **Un solo punto per tutte le chiamate**: token, refresh ed errori sono gestiti qui; le pagine scrivono solo `await api('/projects')` e, in caso di errore, `t('errors.' + err.code)`.
- **Perché il refresh si prova una volta sola** (`retry = false` alla seconda chiamata): se anche dopo il refresh arriva 401, insistere creerebbe un ciclo infinito. C'è un test apposta.
- **Perché `credentials: 'include'`**: senza, il browser non manderebbe il cookie `refresh_token`.
- **Test con `fetch` finto**: `vi.stubGlobal('fetch', …)` sostituisce `fetch` con una funzione che restituisce risposte preparate; `vi.spyOn(store, 'refresh')` sostituisce il refresh dello store. Così il client si prova senza backend.

**Test (11):** URL, Bearer e cookie; niente Authorization senza token; 204 → undefined; 401 → refresh e ripetizione con il token nuovo; refresh fallito → 401 senza ripetere; niente secondo refresh (no ciclo infinito); niente refresh su `/auth/login`; errore `{ code, reason }`; errori di validazione con più codici; risposta non JSON → `ERRORE_SCONOSCIUTO` (poi `UNKNOWN_ERROR`); rete assente → `RETE_NON_DISPONIBILE` (poi `NETWORK_ERROR`).

### Allineamento con la parte B (RF-01 di Russo) · 11/12

**Cosa abbiamo trovato con `git fetch`:** Russo ha finito **RF-01** (registrazione, verifica email, `MailModule`, pagine Registrati e Verifica email) e l'ha unito con la PR #4 **direttamente in `main`**, non in `develop` come chiede `CLAUDE.md`. Quindi `develop` non ha RF-01. → **Da dire a Russo** (vedi punti aperti).

Lui e io avevamo toccato **gli stessi file** (`auth.service.ts`, `auth.controller.ts`, `auth.module.ts`, `auth.service.spec.ts`, `env.ts`, `app.module.ts`, `client.ts`, `package.json`, `pnpm-lock.yaml`): lui per la registrazione, io per il login. Git non può decidere da solo come unirli: sono **conflitti** da risolvere a mano.

**Tre punti in cui eravamo in disaccordo, e cosa abbiamo deciso:**

| Punto | Russo | Noi | Decisione |
|---|---|---|---|
| Formato degli errori | `{ statusCode, code, message }` con `apiError()`, codici in inglese | `{ code, reason }`, codici in italiano | **Quello di Russo** (già in `main`; `CLAUDE.md`: nomi nel codice in inglese). `apiError()` ha in più un `reason` facoltativo |
| Regola della password | lettera + numero + speciale | maiuscola + numero + simbolo | **La nostra**, scritta con le regex Unicode di Russo |
| Rotte di registrazione | senza `@Public()` (quando le ha scritte la guard globale non c'era) | guard globale attiva | **`@Public()` obbligatorio**, altrimenti nessuno potrebbe registrarsi |

#### Passo 1 · Merge di `origin/main` nel branch

Commit: `3ae30d5` (commit di merge).

- `git merge --no-ff --no-commit origin/main` → 8 file in conflitto.
- **`package.json`**: tenute le dipendenze di entrambi (`cookie-parser`, `@nestjs/throttler`, `nodemailer`). **`pnpm-lock.yaml`**: presa la versione di `main` e rigenerata con `corepack pnpm install` (un lockfile non si unisce a mano).
- **`app.module.ts`**: tutti i moduli (`AppConfigModule`, `MailModule`, `CatalogModule`, …).
- **`auth.module.ts`**: la nostra versione (guard globali, throttler); `MailService` arriva da `MailModule`, che è `@Global()`.
- **`auth.service.ts`**: una sola classe con **due sezioni** (`RF-01 · Registrazione` di Russo e `RF-04 · Login` nostra). Il costruttore ora riceve `prisma, jwt, config, mail`.
- **`auth.controller.ts`**: le sue 3 rotte (`register`, `verify-email`, `resend-verification`) + le nostre, con **`@Public()` aggiunto alle sue**.
- **Spec separati**: `auth.service.spec.ts` (nostro, liste in memoria) e `auth.service.register.spec.ts` (suo, `vi.fn()`); nel suo ho cambiato solo la riga del costruttore. Due stili diversi nello stesso file avrebbero confuso.
- **`test/auth.e2e.spec.ts`** (suo): aggiunti `ThrottlerModule` e la **guard globale**, così il test dimostra che le rotte di registrazione funzionano senza token.
- **`client.ts`** del frontend: tenuta la nostra versione, che legge già il `code` come la sua; le sue pagine (`RegisterPage`, `VerifyEmailPage`) usano `err.code` e funzionano uguale.

**Prova dal vivo:** registrazione senza token → 201 e email in Mailpit; login dell'utente appena registrato → `EMAIL_NOT_VERIFIED`: RF-01 e RF-04 lavorano insieme.

#### Passo 2 · Codici di errore in inglese con `apiError()`

Commit: `d2de103` (test rosso), `634654d` (codice).

| Prima | Dopo |
|---|---|
| `CREDENZIALI_ERRATE` | `INVALID_CREDENTIALS` |
| `ACCOUNT_RIFIUTATO` / `ACCOUNT_SOSPESO` / `ACCOUNT_IN_ATTESA` | `ACCOUNT_REJECTED` / `ACCOUNT_SUSPENDED` / `ACCOUNT_PENDING` |
| `EMAIL_NON_VERIFICATA` | `EMAIL_NOT_VERIFIED` |
| `REFRESH_NON_VALIDO` | `REFRESH_TOKEN_INVALID` |
| `NON_AUTENTICATO` / `PERMESSO_NEGATO` | `UNAUTHENTICATED` / `FORBIDDEN` |
| `PASSWORD_ATTUALE_ERRATA` | `CURRENT_PASSWORD_WRONG` |
| `TROPPI_TENTATIVI` | `TOO_MANY_ATTEMPTS` |
| `PASSWORD_DEBOLE` / `PASSWORD_TROPPO_LUNGA` | `PASSWORD_TOO_WEAK` / `PASSWORD_TOO_LONG` |
| `ERRORE_SCONOSCIUTO` / `RETE_NON_DISPONIBILE` (frontend) | `UNKNOWN_ERROR` / `NETWORK_ERROR` |

- Ogni errore ora si crea con `apiError(HttpStatus.X, 'CODICE', 'messaggio in italiano', reason?)` e risponde `{ statusCode, code, message, reason? }`. Il `message` serve a chi legge l'API (Swagger, log); **all'utente si mostra sempre il testo di `it.json`** cercato con il `code`.
- Il test helper `catchHttpError` controlla anche che `statusCode` e `message` ci siano sempre.
- Le **regole restano le stesse**: è cambiato solo il nome dei codici e il formato. Per questo il commit è un `refactor`.
- Prova dal vivo: `{"statusCode":401,"code":"INVALID_CREDENTIALS","message":"Email o password non corrette"}`.

#### Passo 3 · Una sola regola della password

Commit: `2e5d257` (test rosso), `49d17f3` (codice).

- **`@PasswordRules()` riscritta** con `MinLength`, `MaxLength` e tre `Matches` con regex **Unicode**:
  - `\p{Lu}` = una lettera **maiuscola** (anche accentata: `È`);
  - `\p{N}` = un **numero**;
  - `[^\p{L}\p{N}\s]` = un carattere **speciale**: né lettera, né numero, né spazio (es. `! ? # @ . _ - €`).
- **Perché non più `IsStrongPassword`**: riconosce come maiuscole solo `A–Z` (per lei `È` non lo è) e considera lo **spazio** un simbolo. Il form nel browser invece usa le regex Unicode: browser e server avrebbero potuto dare risposte diverse sulla stessa password. Ora usano **le stesse regex**.
- **`RegisterDto`** (Russo) usa `@PasswordRules()` al posto delle sue regole.
- **`register-form.ts`** (form nel browser, Russo): `\p{L}` → `\p{Lu}` (da "una lettera" a "una maiuscola").
- **`it.json`**: testo del suggerimento e dell'errore aggiornati ("con una maiuscola, …").
- **`docs/rf/RF-01-registrazione.md`**: regola aggiornata e indicato dove è scritta.

**Prova dal vivo:** `prova123!` (senza maiuscola) → 400 `PASSWORD_TOO_WEAK`; `Èlite2026_` → 201.

**Imprevisto utile da sapere:** con `curl` da Git Bash su Windows, `Èlite2026_` veniva rifiutata. Abbiamo controllato passo per passo: la regola dentro il container accetta la password; la stessa richiesta fatta con Node (`fetch`), sia diretta al backend sia attraverso nginx, risponde 201. Quindi l'app è giusta: è `curl` su Windows che rovina i caratteri accentati. **Per provare l'API con lettere accentate usare Node, Swagger (`/api/docs`) o il browser, non `curl` da Git Bash.**

---

## Revisione e merge di #11 (RF-03) e #12 (RF-15) · 15/12

- Rivista la PR #11 (RF-03, Russo) prima del merge. Punti da saper spiegare:
  - le regole "un admin non agisce su sé stesso" (409 `CANNOT_TARGET_SELF`) e "resta almeno un admin attivo" (409 `LAST_ADMIN`) stanno nel **backend**, non solo nei pulsanti;
  - `SELECT … FOR UPDATE` sulle righe degli admin attivi: due admin che si declassano a vicenda nello stesso momento non possono leggere entrambi "siamo in 2" e lasciare l'app senza admin;
  - sospensione **immediata**: refresh token revocati e la guard JWT legge lo stato dal DB a ogni richiesta, quindi anche l'access token smette di valere subito.
- Note minori, non bloccanti: `reactivate` non ricontrolla che chi agisce sia ancora admin (le altre azioni sì); `DomainsService.list` fa una `count` per dominio. Resta un **[DA CONFERMARE]** in RF-03: chi diventa admin resta nei team?
- Merge: #11 → `39b54ee`, #12 → `96f25ed`. L'unico file toccato da entrambe era `it.json`: Git l'ha unito da solo, controllato che sia JSON valido. CI di `develop` verde dopo i due merge.

---

## RF-13 · Ricerca persone

Branch `feat/rf-13-ricerca` (RF-14 avrà un branch suo). File del requisito: `docs/rf/RF-13-ricerca-persone.md`.

### Decisioni prese prima di partire

- **Più competenze cercate = le deve avere tutte** (AND), ognuna almeno al livello minimo. Chi cerca "Vue + Figma" per un ruolo vuole persone che sanno fare entrambe le cose.
- **Livello minimo**: Prisma non sa fare `gte` su un enum, quindi una funzione pura `levelsAtLeast('INTERMEDIO')` dà `['INTERMEDIO', 'AVANZATO']` e la query usa `level: { in: [...] }`. È l'ordine BASE=1 < INTERMEDIO=2 < AVANZATO=3 del documento, scritto in modo che Prisma lo capisca.
- **Chi non compare**: admin, account non `ATTIVO`, profili nascosti dalla moderazione (`profileHiddenAt`); l'admin però vede anche i profili nascosti.
- **Disponibilità**: si riusa `availableNowWhere()` di RF-07 ("fino al" scaduto = `DA_AGGIORNARE`).
- **Testo `q`**: ogni parola deve stare nel nome, nel cognome o nel nome di una competenza ("Vue" trova chi ha Vue). Niente ricerca per email: il risultato non la mostra.
- **Ordine**: prima chi ha più competenze *dimostrate* tra quelle cercate, poi disponibilità, poi nome. Prisma non sa ordinare per questo conteggio: si filtra nel DB, si ordina in TypeScript con una funzione pura e poi si taglia la pagina. Con gli utenti di una scuola (centinaia) va bene ed è più semplice di una query SQL scritta a mano.
- **Card leggera** `PersonResultDto` senza email: `UserChip`, percorso, fino a 4 competenze, fino a 3 miniature delle prove (non nascoste).

### Giro 1 · Filtri (`search/people-filters.ts`)

Commit: `194b8c1` (test rosso), `a4c425d` (codice).

- Due **funzioni pure** (niente DB: ricevono dati e restituiscono il filtro Prisma, quindi si testano senza mock):
  - `levelsAtLeast(min)` = `LEVELS.slice(LEVELS.indexOf(min))`;
  - `peopleWhere(filters, viewer, now)`: condizioni fisse (`status: 'ATTIVO'`, `role` Studente o Docente, `profileHiddenAt: null` se non è l'admin) + un array `AND` con una `skills.some` per competenza, la disponibilità (`availableNowWhere`) e un `OR` per ogni parola.
- `now` è un parametro: il test non dipende dall'ora in cui gira.
- **Imprevisto**: dopo i merge il typecheck falliva su file di Russo (`@nestjs/schedule` mancante, client Prisma vecchio). Non era il codice: il mio PC era indietro. Si risolve con `corepack pnpm install --frozen-lockfile` e `npx prisma generate` in `apps/backend`. **Da fare dopo ogni pull con dipendenze o schema nuovi.**

### Giro 2 · Ordine e card (`search/people-results.ts`)

Commit: `1fa2a4d` (test rosso), `15fd0d5` (codice).

- `personSelect`: solo i campi che servono (parte da `userChipSelect` di RF-06, più percorso, competenze e prove con `hiddenAt`).
- `isProven`: stessa regola del profilo (almeno una prova non nascosta). Nel codice "dimostrata" si chiama `proven`, come in RF-06.
- `comparePeople(searchedIds, now)` restituisce la funzione per `Array.sort`. **Catena con `||`**: se il primo confronto dà 0 (pari) si passa al successivo (prove → disponibilità → cognome → nome).
- `toPersonResult`: riusa `toUserChip`, `effectiveAvailability` e `proofImageUrl`: nessuna regola scritta due volte.
- Durante il rosso avevo sbagliato un'attesa nel test delle miniature (le competenze sono in ordine alfabetico, SQL prima di Vue): corretto il test rendendo Vue "cercata".

### Giro 3 · Service, DTO e rotta `GET /api/search/people`

Commit: `84516f6` (test rossi), `5149e4f` (codice).

- `SearchService.people`: `findMany` con il filtro → `sort(comparePeople)` → `slice` della pagina → `map(toPersonResult)`. **Ordina prima di tagliare la pagina**, altrimenti il migliore potrebbe finire in pagina 2. Pagina da 20, al massimo 50.
- `PeopleSearchQueryDto` (`class-validator`): `skillIds` sia ripetuto sia con le virgole (`@Transform(toList)`), `"true"/"false"` → booleani, massimo 10 competenze, parametri sconosciuti → 400 (`forbidNonWhitelisted`). Implementa `PeopleFilters`: TypeScript tiene allineati DTO e filtri.
- Rotta senza `@Public()` (serve il login, guard globale di RF-04) e senza `@Roles` (cerca anche l'admin).
- Test e2e con il service finto, come gli altri e2e del progetto. Backend: 38 file, 373 test verdi.

### Prova dal vivo

Backend ricostruito (`docker compose up -d --build backend`: all'avvio applica anche la migrazione nuova di Russo). Script Node con login vero da nginx (:8090) e 20 controlli, tutti OK:
- senza filtri: solo Giulia, Marco e il docente (niente admin, niente `IN_ATTESA`); nessuna email nella card;
- Vue almeno AVANZATO → Giulia; Figma almeno AVANZATO → nessuno; Vue **e** Figma → Giulia; Vue **e** NestJS → nessuno;
- testo "nest" → Marco (competenza); "giulia vue" → Giulia; testo dell'email → nessuno; solo docenti → il docente; `minLevel=ESPERTO` → 400;
- docente con Vue BASE **dimostrata** prima di Giulia con Vue AVANZATO senza prove; con la prova nascosta torna prima Giulia;
- profilo nascosto: lo studente non lo vede, l'admin sì; account sospeso: non lo vede nessuno;
- "fino al" scaduto: non compare tra i DISPONIBILE, compare tra i DA_AGGIORNARE;
- paginazione: pagina 2 da 2 → 1 risultato, totale 3; senza token → 401.

I casi particolari (prova, nascosto, sospeso, data scaduta) li ha preparati lo script nel DB locale e poi li ha tolti: DB controllato dopo, è com'era.

### Giro 4 · Filtri nel link (`pages/explore/explore-query.ts`)

Commit: `5e513fe` (test rosso), `c5209d9` (codice), `5dfa79e` (fix del typecheck).

- `readExploreQuery` (link → stato) e `toExploreQuery` (stato → link). Chiavi **in italiano** perché si vedono nella barra degli indirizzi.
- Un valore sbagliato in un link modificato a mano si **ignora** (non manda 400 al backend). Stessi limiti del backend (100 caratteri, 10 competenze).
- Test di **andata e ritorno**: scrivere lo stato nel link e rileggerlo dà lo stesso stato = "ricarica = stessi filtri".
- **Errore mio**: avevo concatenato i comandi con `;` e il commit verde è partito con il typecheck rosso (`LocationQueryRaw` ammette `undefined`, `LocationQuery` no). Corretto con un commit `fix` nuovo (`toExploreQuery` restituisce `Record<string, string>`). Da allora solo `&&`: un errore ferma il commit.

### Giro 5 · Client API (`api/search.ts`)

Commit: `050f016` (test rosso), `dfde5c0` (codice).

- `peopleSearchQuery(q, filters)` con `URLSearchParams`: `append` per le competenze (con `set` resterebbe solo l'ultima), niente valori vuoti.
- **Due livelli di nomi**: nel link in italiano (`competenze`, `livello`), verso l'API in inglese (`skillIds`, `minLevel`). `PeopleFilters` fa da ponte.
- Nel test `vi.mock('./client')`: nessuna richiesta vera.

### Giro 6 · Stato della scheda (`pages/explore/people-search.ts`)

Commit: `caa7d30` (test rosso), `6a4d4d6` (codice).

- `usePeopleSearch(fetchPage)`: risultati, totale, caricamento, errore. Riceve `fetchPage` come parametro (come `useFeed` di Russo): nei test una funzione finta.
- **Race condition**: ogni ricerca prende un numero; se quando arriva la risposta il numero non è l'ultimo, la risposta (o l'errore) si scarta. Nei test `deferred()` simula una rete lenta senza timer.
- `changeFilters`: cambiare un filtro riporta a pagina 1.

### Giro 7 · Pagina `ExplorePage.vue`

Commit: `a4f42ef`.

- Il **link è l'unica fonte dello stato**: `state = readExploreQuery(route.query)`; ogni azione scrive un link nuovo; quando il link cambia parte la ricerca.
- `router.push` per filtri, scheda e pagina (il tasto indietro torna al passo prima); `router.replace` per il testo, 300 ms dopo l'ultimo tasto.
- Filtri in colonna su desktop, in un `Drawer` dal basso su mobile. Il `Drawer` in basso di PrimeVue è alto 10rem: gli ho dato `height: auto; max-height: 85vh`.
- **Prova nel browser** con il Playwright del repo e **Edge** (`channel: 'msedge'`, così non serve scaricare Chromium), desktop e Pixel 7: 16 controlli OK (link, testo che resta cambiando scheda, indietro, ricarica, filtri, azzera, tastiera, pannello su mobile). In console solo il 401 di `/api/auth/refresh` all'apertura di `/accedi` senza sessione: è previsto (RF-04).

### Chiusura di RF-13

- Requisito spuntato con le "Scelte fatte" (`2eec464`), controlli come la CI in locale, PR #13 con CI verde (lint, test, build, E2E), merge in `develop` (`d52668c`).

---

## RF-14 · Ricerca progetti e ruoli aperti

Branch `feat/rf-14-ricerca-progetti`, partito da `develop` con RF-13 già dentro (riusa `SearchModule` ed `ExplorePage`). File del requisito: `docs/rf/RF-14-ricerca-progetti-e-ruoli.md`.

### Decisioni prese prima di partire

- **Filtro "Livello" nella scheda Ruoli = il mio livello**: scelgo il livello che ho e compaiono i ruoli che chiedono **al massimo** quel livello (Intermedio → ruoli con min. Base o Intermedio). Vale per le competenze scelte, o per tutte quelle del ruolo se non ne scelgo. È il verso opposto del livello minimo di RF-13: lì cerco persone brave almeno così, qui cerco ruoli alla mia portata.
- **Scheda Progetti senza filtro Stato = progetti non conclusi** (Aperto e In lavorazione), dai più recenti. I conclusi solo scegliendo Stato = Concluso. Il documento dice "progetti aperti più recenti" e il wireframe mostra anche un progetto "In lavorazione".
- **Il testo cerca anche nelle competenze**: progetti per titolo, descrizione o competenza richiesta da un ruolo; ruoli per titolo, descrizione, titolo del progetto o competenza. Così "Vue" dà risultati coerenti in tutte e tre le schede ("le due schede rispondono allo stesso testo cercato").
- **Visibilità come il feed di RF-08**: niente progetti eliminati; i nascosti solo per l'admin e il proprietario.
- **Scheda Ruoli**: solo ruoli `APERTO` di progetti non `CONCLUSO`. "Adatto a te" riusa `matchesRole` di RF-09. Il bottone Candidati compare solo se ci si può candidare (non admin, non proprietario o membro, nessuna candidatura in attesa sul ruolo), con le stesse regole del backend di RF-10, e apre `ApplyDialog` di RF-10.
- **Paginazione**: Progetti con `skip`/`take` nel DB (l'ordine per data Prisma lo sa fare). Ruoli come RF-13: filtro nel DB, "adatti a me" in TypeScript, poi la pagina.

### Giro 1 · Filtri (`search/project-filters.ts`)

Commit: `66230fd` (test rosso), `b7611e8` (codice).

- `projectsWhere` e `rolesWhere`, funzioni pure come in RF-13. `visibleProject(viewer)` = stessa regola del feed di RF-08.
- **Il mio livello con `skills.none`**: "nessuna competenza del ruolo chiede più del mio livello" = "tutte chiedono al massimo il mio livello". `levelsAbove('BASE')` = `['INTERMEDIO', 'AVANZATO']`. Un `minLevel` vuoto vuol dire "qualsiasi livello", quindi non blocca mai. Con competenze scelte conta solo il livello chiesto per quelle.
- "Solo con ruoli aperti" esclude comunque i progetti conclusi.
- Refactor: `searchWords(q)` (massimo 5 parole) spostata in un punto solo e usata da RF-13 e RF-14.

### Giro 2 · Miniature e risultati dei ruoli (`search/project-results.ts`)

Commit: `582f7d2` (test rosso), `0889211` (codice).

- `toProjectThumb`: ruoli aperti = `APERTO` con posti liberi, zero se il progetto è concluso.
- `toRoleResult` **riusa `toRole` di RF-09** (posti, competenze, `matchesMe`): in `project-view.service.ts` di Russo ho solo aggiunto `export` a `roleSelect`, `RoleRow` e `toRole`.
- `canApply`: stesse regole del backend di RF-10 (non admin, non proprietario o membro, nessuna candidatura in attesa, posti liberi). `applied` serve per "Candidatura inviata". Sotto il minimo il ruolo non è "adatto", ma ci si può candidare lo stesso.

### Giro 3 · Service, DTO e rotte

Commit: `de46e76` (test rossi), `d177529` (codice).

- `GET /api/search/projects`: filtro, ordine (più recenti) e pagina **nel DB** (`skip`/`take` + `count`).
- `GET /api/search/roles`: il DB filtra; poi competenze, team e candidature in attesa di chi guarda (3 query in parallelo con `Promise.all`; per l'admin nessuna); "adatti a me" in TypeScript; poi la pagina. Il totale conta solo i ruoli adatti.
- Il filtro del livello nella rotta si chiama `myLevel` (non `minLevel` come nel documento) perché vuol dire "il mio livello", il contrario di RF-13.
- DTO: una classe base `SearchQueryDto` (testo, competenze, pagina) estesa dalle tre schede: le regole di validazione comuni sono scritte una volta sola.
- Test e2e delle rotte con il service finto (400 su filtri sbagliati, `status` sui ruoli o `myLevel` sui progetti rifiutati). Backend: 42 file, 412 test verdi.

### Prova dal vivo

Backend ricostruito; script Node con login vero di Marco, Giulia, docente e admin; 6 progetti di prova creati nel DB locale (concluso, nascosto, eliminato, con ruolo chiuso…) e tolti alla fine. 24 controlli OK, tra cui:
- progetti: niente conclusi senza filtro, nascosto visibile solo ad admin e proprietario, "solo con ruoli aperti", testo trovato dalla competenza, area, paginazione;
- ruoli: "adatti a me" diverso per Marco (NestJS) e Giulia (Vue, ma non i ruoli del suo progetto); il mio livello BASE toglie il ruolo che chiede Vue INTERMEDIO, ma con Figma scelto conta solo Figma;
- candidatura in attesa → "inviata"; scaduta → di nuovo "Candidati"; 401 senza token, 400 su stato inesistente.

### Figma collegato

- L'account Figma (education) è collegato a Claude Code: legge i frame direttamente dal file dei wireframe (`docs/wireframe/README.md`), con misure, colori e icone, invece di partire dalle PNG.
- Decisione: **l'app deve essere come il design di Figma**, con dati demo e foto. Ordine concordato: (1) RF-14 con il design, (2) tema globale + barra in basso su mobile, (3) seed demo con le foto, (4) RF-12 e RF-16 con il design, (5) le altre pagine frame per frame, (6) E2E. Chat e Reel restano fuori (extra).
- Russo sta passando le email da Mailpit a Gmail SMTP: quando lo pubblica, rileggere i `.md` cambiati e allineare.

### Giro 4 · Filtri di Progetti e Ruoli nel link

Commit: `4b2006b` (test rosso), `2fc65b8` (codice).

- Lo stato di Esplora ora ha `people`, `projects` e `roles`. **Si leggono solo i filtri della scheda aperta**: `livello` in Persone è il livello minimo, in Ruoli è il mio livello; leggendo tutto, cambiando scheda il filtro avrebbe cambiato significato.

### Giro 5 · Client API

Commit: `3e3a8f0` (test rosso), `7e826c3` (codice).

- Una funzione `searchQuery` comune alle tre schede (testo, competenze ripetute, pagina dalla seconda, niente valori vuoti); `SearchPage<T>` generico.

### Giro 6 · `useSearch` generico

Commit: `9e5370e` (test rosso), `ddad42f` (refactor).

- `usePeopleSearch` → `useSearch<T, F>` (generics di TypeScript: `T` = risultato, `F` = filtri). Stessa logica dell'ultima ricerca che vince per le tre schede. Nei test il tipo va scritto (`useSearch<PersonResult, PeopleFilters>`) perché un `vi.fn()` non ha tipo.

### Giro 7 · Pagina Esplora come in Figma

Commit: `22c90d0`.

- Letti con il collegamento a Figma i frame 02, 03 e 04 (versione chiara). Componenti nuovi in `components/explore/`: `ExploreChip` (pillola: `toggle` con `aria-pressed`, `menu` con `aria-haspopup`), `ProjectThumbCard`, `ProjectStatusPill`, `RoleResultCard`, `PersonResultCard`. Icone scaricate da Figma in `src/assets/icons/`; colori del design come variabili `--nido-*` in `style.css`.
- Le schede di PrimeVue restano (tastiera e ARIA già giusti) ma con lo stile "segmented control". In PrimeVue 5 il contenitore è `.p-tablist-content` con `role="tablist"`: il CSS punta al ruolo ARIA, più stabile dei nomi delle classi. Tolte le frecce di scorrimento delle schede.
- Candidati dalla scheda Ruoli apre `ApplyDialog` di RF-10; dopo l'invio la card dice "Candidatura inviata".
- **Prova nel browser** (Edge, Pixel 7 e desktop): 12 controlli OK (pillole e link, ricarica, filtri che non passano da una scheda all'altra, "Adatti a me" per Marco, candidatura vera dal browser e poi tolta dal DB, tastiera). Due controlli erano falliti per tempi dello script (letto prima che arrivassero i dati), non della pagina: aggiunte le attese.
- Ancora diverso dal design, ma non per Esplora: sfondo caldo e font Inter (tema globale), barra in alto/in basso (layout), foto dei progetti (seed demo), banner della licenza PrimeVue.

### Chiusura di RF-14

- PR #16 con CI verde (lint, test, build, E2E), merge in `develop` (`c9b017c`).
- Russo ha unito le email con Gmail (PR #14: `SMTP_USER`/`SMTP_PASSWORD` facoltativi, sezione nel README) e un fix della cache di nginx (PR #15). Riletti: nessun conflitto, il `.env` locale resta su Mailpit.

---

## Tema e layout come in Figma (passo 2 del piano)

Branch `feat/tema-figma`.

- **Decisione**: nella barra in basso il design ha Chat, ma la chat è un extra non fatto: al suo posto c'è la **Casella** (con il contatore). Si rimette Chat quando ci sarà.
- `chore` `e87caa1`: font **Inter** ospitato nell'app (`@fontsource-variable/inter`), niente chiamate a Google Fonts.
- `19c5d4d`:
  - `src/theme.ts`: **preset PrimeVue** (`definePreset(Aura, …)`) con primary arancio `#ff5a36`, superfici calde, angoli 12–20px. Cambia l'aspetto di **tutte** le pagine senza toccarne il codice. Sfondo della pagina `#faf8f5`.
  - **Barra in alto** (frame D1): logo a uovo di Figma, ricerca rapida che apre Esplora, Home · Esplora · Casella · Area admin, Nuovo progetto, campanella, avatar con il menu dell'account (Il mio profilo, Modifica profilo, Le mie richieste, Esci). Prima mancava anche il link a Esplora.
  - **Barra in basso su mobile**: Home · Esplora · Nuovo · Casella · Profilo (admin: Home · Esplora · Admin · Casella). Il contenuto ha il margine in basso per non finirci sotto.
  - `StatusTag` (stati in tutta l'app) ora è la pillola con pallino del design.
  - Icone a tratto singolo come **maschera CSS** (`MaskIcon`): il disegno è il file di Figma, il colore segue il testo (grigio o arancio se la voce è attiva).
  - Problemi trovati con gli screenshot e corretti: icone piene (Vite incorpora gli SVG piccoli come `data:` URL: dentro `url()` servono le virgolette); bottoni-link sottolineati.
  - Durante gli screenshot il login falliva: era il **limite di 5 tentativi al minuto** di RF-04 (troppi login di prova di fila). Funziona come deve.
- **Licenza PrimeVue 5**: fa parte di **PrimeUI**, gratuito per studenti con la *Community License* ma serve una **chiave**; senza, il banner "Invalid PrimeUI License" copre Casella e Profilo nella barra in basso. Scelta: opzione (a), chiave gratuita. `feat` dopo: la chiave si legge da `VITE_PRIMEUI_LICENSE` nel `.env` principale (anche nella build Docker, come `ARG`); README e `.env.example` spiegano come. Vite espone al browser solo le variabili `VITE_*`.

### Chiusura del tema

- PR #17. Al primo giro l'**E2E su mobile era rosso** (passo 3, crea progetto): la barra in basso, fissa, copriva le azioni fisse del form ("Pubblica progetto"). Bug vero, non del test. Come nel frame Figma 09 (che non ha la barra), nel form del progetto la barra in basso non c'è: flag `hideBottomNav` sulla rotta (`9f8161f`). Al secondo giro CI verde, merge (`3094cc1`).

---

## Dati demo con foto (passo 3 del piano)

Branch `chore/seed-demo`.

- Le foto vengono dal file Figma: sono 5 (studenti al tavolo, magazzino del lab, treno, serra, wireframe su carta), usate sia per i progetti sia per le prove; nel design gli avatar sono iniziali su colore pastello, non foto. Scaricate in `apps/backend/prisma/seed-assets/` (erano JPEG con estensione .png: rinominate in .jpg).
- `prisma/seed-demo.ts` (chiamato da `seed.ts` al posto del vecchio blocco demo): 11 persone (2 docenti) con percorso, bio, disponibilità diverse (anche "da aggiornare" e "non disponibile"), competenze e prove con foto; 7 progetti come nei wireframe (uno In lavorazione, uno Concluso) con ruoli, competenze richieste, membri entrati con il loro ruolo e storico `INGRESSO`; 3 candidature e 2 inviti in attesa con la notifica a chi li riceve (stesso payload dei service di RF-10/11).
- Le foto si copiano negli upload **come un upload vero** (nome UUID, nel DB solo il percorso relativo). Se il percorso c'è ma il file no (volume degli upload nuovo), si ricopia.
- **Idempotente**: tutto si crea solo se non c'è già (email, titolo, titolo della prova, coppia ruolo-persona). I dati del profilo si scrivono solo alla creazione: le modifiche fatte durante la demo restano.
- I tre account che c'erano già (Giulia, Marco, Laura) restano uguali: li usano il README e l'E2E; ora hanno anche bio e disponibilità.
- **Provato**: (1) sul DB locale, seed lanciato due volte: conteggi identici; (2) su un **DB nuovo** creato apposta nello stesso Postgres (migrazioni + seed, due volte), come nella CI: 12 utenti, 7 progetti, 12 ruoli (2 chiusi: quello pieno e quello del progetto concluso), 11 membri, 10 prove, 3 candidature, 2 inviti, 5 notifiche; poi DB tolto. Screenshot di Esplora, Home e Profilo: nessuna immagine rotta.
- Pulizia del DB locale: tolte 2 notifiche rimaste dalle mie prove (candidature di prova già cancellate).

- PR #18 (CI verde) unita in `develop` (`29a3d33`). La creazione della PR con `gh pr create` falliva per un errore temporaneo di GitHub (GraphQL): creata con l'API REST (`gh api …/pulls -X POST`).

---

## RF-12 · Gestione dei membri

Branch `feat/rf-12-membri`. File del requisito: `docs/rf/RF-12-gestione-membri.md`. Prima di partire: app locale ricostruita da `develop` e aperta nel browser per vedere il design.

**Decisione**: dopo il passaggio di proprietà il vecchio proprietario **resta nel team** (senza ruolo) e può uscire quando vuole, con il suo motivo.

### Giro 1 · Rimuovere un membro (`projects/members.service.ts`)

Commit: `751ac51` (test rosso), `8c962a4` (codice).

- Tutto in una transazione: `leftAt` (la riga non si cancella: resta negli "Ex membri"), log `RIMOZIONE` con il motivo, `RoleSeatsService.recalculate` di RF-09 con `reopenIfFree` (il ruolo pieno torna `APERTO`), notifica `MEMBRO_RIMOSSO`.
- Riusa `ProjectAccess.ownerEditable` (proprietario e progetto non concluso). Errori: 403 non proprietario, 409 `PROJECT_CONCLUDED`, 409 `CANNOT_REMOVE_OWNER` su sé stesso, 404 `MEMBER_NOT_FOUND`.
- **Concorrenza**: `updateMany` con `leftAt: null` nel `where`: se è già uscito nessuna riga cambia → 404, niente log né notifiche.
- **Test instabile trovato** (non di RF-12): ogni tanto, solo sul mio PC Windows, il processo che esegue `auth.controller.spec.ts` si chiude con il codice `3221226505` (`0xC0000409`, crash del codice nativo, probabilmente `argon2`): Vitest conta "43 file su 44" ma nessun test fallisce. Nella CI (Linux) non succede.

### Giro 2 · Uscire dal progetto

Commit: `d552554` (test rosso), `c91fcc8` (codice).

- Il proprietario non può uscire (409, prima passa la proprietà). Log `USCITA`, posto liberato, `MEMBRO_USCITO` a tutti i membri ancora attivi (proprietario compreso), non a chi esce.
- Refactor: `endMembership()` comune a rimozione e uscita.

### Giro 3 · Passare la proprietà

Commit: `8c37b07` (test rosso), `5f7a5f7` (codice).

- Solo a un membro attivo diverso da sé (409 `ALREADY_OWNER`, 404 se non è membro). `updateMany` con `ownerId: io` nel `where`: se nel frattempo la proprietà è già passata → 403, niente log né notifiche. Log `PASSAGGIO_PROPRIETA`; `PROPRIETA_PASSATA` al nuovo proprietario e agli altri, con `newOwnerId`/`newOwnerName` (le chiavi che il frontend di Russo usa già per "ora è tua").

### Giro 4 · Lista e rotte

Commit: `13c0ef6` (test rossi), `4c9f2bd` (codice).

- `GET /api/projects/:id/members` → `{ active, past }` (ex membri dal più recente, con il ruolo avuto e `leftAt`), per chi può vedere il progetto.
- `DELETE /api/projects/:id/members/:userId`, `POST /api/projects/:id/leave`, `POST /api/projects/:id/transfer-ownership`: 204; motivazione con `RequiredReasonDto` (400 `REASON_REQUIRED` anche con soli spazi), `TransferOwnershipDto` con `userId` UUID.
- **Prova dal vivo** sui dati demo (21 controlli OK, poi DB rimesso com'era): Marco esce da "Magazzino lab" (Sara riceve la notifica, Marco finisce tra gli ex membri e non vede più lo storico); Davide rimuove Sofia da "Sito fiera ITS" (il ruolo Copywriter, che era pieno, torna `APERTO`); Davide passa la proprietà a Luca, resta nel team, non può più rimuovere nessuno e poi può uscire.

### Giro 5 · Client API e azioni da mostrare

Commit: `90c880a` (test rossi), `2e1b269` (codice).

- `api/members.ts`: `getTeam`, `removeMember`, `leaveProject`, `transferOwnership`, `memberErrorKey` (codice del backend → testo in `it.json`).
- `pages/projects/team-actions.ts`, funzioni pure: `canRemove` (proprietario su un membro attivo non proprietario), `canLeave` (permesso `canLeave` del backend), `transferCandidates` (membri attivi diversi dal proprietario). Su un progetto concluso nessuna azione.

### Giro 6 · Scheda Team e finestre

Commit: `9cfb31b`.

- Letti da Figma i frame 05 (mobile) e D2 (desktop, vista proprietario): "Passa proprietà" sta nella colonna "Gestisci il progetto"; la scheda Team non è disegnata, quindi ha lo stile del riquadro "Team" di D2.
- `components/projects/TeamPanel.vue` (membri attivi con menu ⋯ "Rimuovi dal team", "Esci dal progetto", "Ex membri"); in `ProjectDetailPage.vue` di Russo cambiano solo la scheda Team, il bottone e la finestra "Passa proprietà". `ReasonDialog` ha uno **slot** per la scelta del membro: la logica del motivo obbligatorio resta una sola.
- **Bug di accessibilità trovato con la prova nel browser**: la `Select` di PrimeVue senza scelta mette il segnaposto come `aria-label`, che prevale su `<label for>` (il lettore di schermo diceva "Scegli un membro del team" invece di "Nuovo proprietario"). Corretto con `aria-labelledby`, anche nella `MultiSelect` delle competenze di Esplora.
- Il messaggio "Ora il proprietario è …" compare dopo aver ricaricato i permessi, così non si vede per un attimo il bottone sbagliato.
- **Prova nel browser** (desktop e Pixel 7, 9 controlli OK, poi DB rimesso com'era): motivo obbligatorio, rimozione con "Ex membri", passaggio di proprietà con la scelta del membro, uscita da mobile. Due controlli erano falliti per tempi dello script (controllo fatto prima del ricaricamento): aggiunte le attese.

- PR #19 (CI verde) unita in `develop` (`9a690db`).

---

## RF-16 · Segnalazioni e moderazione

Branch `feat/rf-16-segnalazioni`. File del requisito: `docs/rf/RF-16-segnalazioni-e-moderazione.md`.

**Già pronto prima di partire**: modello `Report` con il CHECK "un solo contenuto", `hiddenAt`/`profileHiddenAt` già rispettati da feed, ricerca, dettaglio e profilo, azioni del log admin, permessi `canReport`/`canModerate`, banner "Nascosto dalla moderazione" e "Profilo non disponibile".

**Decisione**: la chat è un extra non ancora fatto. Il backend supporta anche i **messaggi** (segnalazione, anteprima con il messaggio e i 5 precedenti, nascondi e ripristina, con i test), ma il bottone "Segnala" sui messaggi arriverà con la chat.

### Giro 1 · Migrazione e segnalazione (`reports/reports.service.ts`)

Commit: `2623e91` (migrazione), `77088fe` (test rosso), `1c55d5a` (codice).

- **Migrazione** `segnalazioni_dettagli`: colonna `details` (lo schema aveva solo `reason`, che ora è il codice del motivo dalla lista) e **4 indici unici parziali** `WHERE status = 'APERTA'`: una sola segnalazione aperta per contenuto e persona anche se arrivano due richieste insieme (`P2002` → 409). Dopo l'archiviazione si può segnalare di nuovo.
- Regole: l'admin non segnala (403); il proprio contenuto no (409 `CANNOT_REPORT_OWN`); il contenuto deve esistere ed essere visibile a chi segnala (404 `TARGET_NOT_FOUND`, che non rivela se esiste). Per i progetti riusa `ProjectAccess.canSee`.

### Giro 2 · Coda e dettaglio per l'admin (`reports/reports-admin.service.ts`)

Commit: `3b21fc5` (test rosso), `d70beaf` (codice).

- Coda: una riga per contenuto con il numero di segnalazioni, motivo e data della più recente, etichetta (titolo, nome, inizio del messaggio), se è già nascosto. Di default le aperte; filtri per stato e tipo.
- Dettaglio: tutte le segnalazioni sul contenuto, autore (con lo stato dell'account), anteprima. **Messaggio: solo lui e i 5 precedenti** (`take: 5`, `createdAt < segnalato`), gli allegati solo del segnalato.

### Giro 3 · Azioni dell'admin

Commit: `c4b2d41` (test rosso), `15a8294` (correzione del test: mancavano i dati finti di profilo, prova e messaggio), `02324a4` (codice).

- Archivia (motivo facoltativo), Nascondi (`hiddenAt` o `profileHiddenAt`), Sospendi autore (**riusa la sospensione di RF-03**), Ripristina. Ognuna chiude **tutte** le segnalazioni aperte sullo stesso contenuto e scrive nel log admin con il motivo; se non ce n'è nessuna aperta (già gestite) → 409.
- La sospensione di RF-03 apre la sua transazione e Prisma non annida le transazioni: prima si sospende, poi si chiudono le segnalazioni. Se la sospensione fallisce (es. ultimo admin), le segnalazioni restano aperte.

### Giro 4 · Rotte

Commit: `56df3b6` (test rosso), `2789ac7` (firma dell'`it.each` per il typecheck), `fe1380b` (codice).

- `POST /api/reports` (`@Roles` Studente/Docente; motivo dalla lista `REPORT_REASONS`, dettagli max 500); `/api/admin/reports` (`@Roles('ADMIN')`): coda, dettaglio, `archive`, `hide`, `suspend-author`, `restore` (motivo obbligatorio tranne archivia).
- `AdminModule` ora esporta `AdminUsersService`; `ReportsModule` registrato.
- `prisma migrate dev` aveva cambiato solo il fine riga di `migration_lock.toml`: rimesso com'era.
- **Prova dal vivo** (29 controlli OK, poi DB rimesso com'era): Marco e Giulia segnalano "Bot orari treni" (una riga con 2 segnalazioni); nascosto sparisce dal feed, da Esplora e dal dettaglio per gli altri ma il proprietario lo vede; log con il motivo; ripristinato torna. Profilo di Luca nascosto (solo il nome, fuori da Esplora) e ripristinato; prova "Clone meteo" nascosta e ripristinata; Davide sospeso dalla segnalazione (non entra più) e riattivato con RF-03; archiviata una segnalazione, poi si può segnalare di nuovo.

### Giro 5 · Client API e azioni da mostrare

Commit: `3baf07c` (test rossi), `1b26a01` (codice).

- `api/reports.ts` (i motivi sono gli stessi del backend, dettagli solo se scritti, `reportErrorKey`); `pages/admin/report-format.ts`: `targetLink` (la prova porta al profilo del suo autore, il messaggio a nessuna pagina) e `availableActions` (con segnalazioni aperte Archivia, Nascondi se non nascosto, Sospendi se l'autore è attivo; Ripristina se nascosto).

### Giro 6 · Segnala e pagina Segnalazioni

Commit: `879cd68`.

- `components/ReportButton.vue` (bottone + finestra: motivo con i radio in un `fieldset`, dettagli con il contatore) nel dettaglio progetto, nel profilo e su ogni prova; `pages/admin/ReportsPage.vue` (prima era un segnaposto) nello stile delle card del frame D3.
- **Bug trovato con la prova nel browser**: la coda restava in caricamento. Il `watch` con `immediate: true` partiva subito e usava due `const` dichiarate più in basso (*temporal dead zone*): errore nel setup, nessuna chiamata all'API. Spostato dopo le dichiarazioni.
- I messaggi "fatto" compaiono dopo aver ricaricato coda e dettaglio, come in RF-12.
- **Prova nel browser** (12 controlli OK, poi DB rimesso com'era): motivo obbligatorio, segnalazione del progetto e messaggio "già segnalato", segnalazione di una prova da mobile, niente "Segnala" sul proprio profilo; l'admin vede la coda, nasconde (Marco non vede più il progetto), ripristina, archivia senza motivo; nel log admin le tre azioni. In console solo il 409 e il 404 attesi dai passi di prova. Errori dello script corretti strada facendo: il limite dei login di RF-04 dopo troppe prove di fila, e `getByRole` che confronta anche parti del nome ("Archivia" trovava "Archiviate": serve `exact: true`).

- PR #21 (CI verde) unita in `develop` (`b4041c4`). Il primo push era fallito per una risposta vuota di GitHub (rete): ripetuto. Con questa PR **tutti i requisiti RF-01…RF-16 sono fatti**. Resta aperta la PR #20 di Russo (`fix/trust-proxy-hops`).

---

## Passo 5 · Pagine come in Figma: Home

Branch `feat/design-home`. Frame 01 (mobile) e D1 (desktop).

- **Colonna laterale** (D1): "Il tuo stato" con "Aggiorna disponibilità", "Persone che potrebbero servirti" (mappa pagine: profili con le competenze richieste dai miei progetti aperti), "Competenze più cercate" (link a Esplora › Ruoli già filtrata). L'API delle proposte non ha le competenze dei ruoli, quindi tutto si calcola **dai progetti già caricati nel feed** (che hanno i ruoli aperti con le competenze) più una sola ricerca persone di RF-13. Nessun backend nuovo.
  - TDD: `45a209f` (test rosso), `59e7e55` (`pages/home/home-sidebar.ts`: `topSkills`, `wantedSkills`, `suggestedPeople`).
- `8139ffc`: card del feed (`ProjectCard` di Russo, logica invariata) con avatar più grande, foto con lo stato sopra, titolo grande, ruoli come pillole viola (piena con ★ se "adatto a te"), Copia link con l'icona di Figma; tag "Docente" viola in `UserChip` (vale ovunque). Su mobile (frame 01) sopra il feed solo "Il tuo stato" con "Cambia"; su desktop due colonne (feed 600px, colonna 320px).
- Il "⋯" in alto a destra del post nel design non ha un'azione nei requisiti: non c'è.
- Imprevisti: una classe `.status` già usata nella Home per lo spinner (la card "Il tuo stato" era centrata) → rinominata; nello script degli screenshot `viewport: undefined` cancellava il viewport del Pixel 7; il limite dei login (5 al minuto **per IP**) scattava con le prove: lo script ora aspetta e riprova.

- PR #22 (CI verde) unita in `develop` (`1035357`).

## Passo 5 · Pagine come in Figma: Dettaglio progetto

Branch `feat/design-dettaglio`. Frame 05 (mobile, vista di chi si candida) e D2 (desktop, vista del proprietario).

- TDD: `2597454` (test rosso), `4dabd87` (`pages/projects/project-detail-format.ts`: `seatsPercent` tra 0 e 100, `teamPreview` con il proprietario prima e al massimo 4 persone più "e altri N").
- `74f4738`:
  - **intestazione**: su mobile copertina larga in alto, poi stato, titolo, proprietario; su desktop immagine 220×150 a sinistra con titolo e descrizione a destra;
  - **schede** a "segmented control" con il numero accanto (Team grigio, Candidature arancio). Lo stile era solo in Esplora: spostato in `style.css` come classe `nido-tabs` (`nido-tabs--fill` per le schede larghe come in Esplora), così è uno solo;
  - **card dei ruoli** (05): titolo e descrizione, "1/2 occupati" viola, barra dei posti, "★ Adatto a te", competenze "Vue · min. Intermedio", bottone arancio "Candidati per questo ruolo" a tutta larghezza, oppure il riquadro giallo "Candidatura inviata · in attesa" con l'orologio e "Ritira";
  - **colonna laterale** (D2): "Gestisci il progetto" con le icone di Figma (Modifica, Cambia stato, Gestisci ruoli e posti, Passa proprietà, Elimina in rosso), "Ruoli e posti" con le barre, "Team". Su mobile resta solo la card delle azioni. "Gestisci ruoli e posti" apre la Panoramica e porta il focus sull'elenco dei ruoli, dove ogni ruolo ha il suo "Gestisci" (RF-09).
- `5b64bbb`: l'E2E cercava il testo esatto "Candidatura inviata", ora "Candidatura inviata · in attesa" come nel design.
- Non fatto: la tabella delle candidature di D2 (resta la card `ApplicationCard` di Russo, con le stesse azioni) e i bottoni "indietro" e "⋯" sopra la copertina del frame 05 (il "Segnala" è accanto al proprietario).
- Imprevisto: in PrimeVue 5 l'elemento con `role="tablist"` è `.p-tablist-content`, che ha `flex: 1 1 auto`: per avere le schede larghe quanto il testo serve `flex: 0 1 auto`.

## E2E della chat base · 17/12

Branch `test/e2e-chat`. La chat è un extra (`docs/rf/EXTRA-chat-diretta.md`, versione base del 16/12, PR #39); questo test prova il punto "messaggi in tempo reale tra due browser".

- `a8886ce`: il `login` degli E2E spostato in `e2e/tests/support/login.ts`, così lo usano tutti e due i file. Playwright prende come test solo i `*.spec.ts`, quindi `support/` non viene eseguito.
- `f09ff3a`: `e2e/tests/chat.spec.ts`, un solo test con **due browser** (il secondo è un `browser.newContext()` con lo stesso dispositivo del progetto, desktop o Pixel 7):
  1. chi riceve apre Chat e resta lì;
  2. chi scrive cerca la persona in Esplora › Persone, apre il profilo, «Messaggio» → `/chat/:id`, scrive e invia con **Invio**; il campo si svuota;
  3. chi riceve, **senza ricaricare**, vede in lista la chat con il messaggio e "non letti", la apre e risponde con il bottone **Invia**;
  4. chi ha scritto vede la risposta arrivare nella conversazione aperta; dopo il ricaricamento i due messaggi ci sono ancora, nell'ordine giusto.
- **Perché due coppie**: desktop e mobile girano in parallelo. Con la stessa coppia scriverebbero nella stessa conversazione e l'anteprima in lista potrebbe essere il messaggio dell'altro progetto. Desktop: Giulia → Marco; mobile: Luca Verdi → Chiara Conti (dati demo, `SEED_DEMO=true` anche in CI). Ogni messaggio ha un numero unico (`Date.now()`).
- **Limite dei login** (5 al minuto per IP + email): ogni account del test entra una volta sola, e non sono gli account del percorso principale.
- **TDD su una funzione già fatta**: il test è passato al primo colpo. Per essere sicuri che controlli davvero il tempo reale, una copia temporanea con il WebSocket bloccato (`context.route('**/socket.io/**', abort)`) nel browser di chi riceve è **fallita** proprio al passo "non letti" (riga 54). Copia poi cancellata.
- Imprevisto: i container locali erano di 42 ore prima, senza la chat (`/api/conversations` → 404): ricostruiti con `docker compose up --build`. Playwright 1.63 cerca Chromium 1255, sul PC c'è il 1243: si usa `PW_CHROMIUM_PATH`.
- Suite completa in locale: 14 test verdi (12 del percorso principale + 2 della chat), `tsc` ed `eslint` puliti.
- Nota: il test lascia nel DB locale le conversazioni Giulia–Marco e Luca–Chiara (in CI il DB è nuovo a ogni giro).

---

## Punti aperti

- [x] **Licenza PrimeVue 5**: risolto passando a **PrimeVue 4** (MIT, nessuna chiave), PR #24. `VITE_PRIMEUI_LICENSE` non serve più.

- [x] Correggere l'ADR-005: path del cookie `/api/auth` (non `/api/auth/refresh`). Fatto (commit `7c273b3`).
- [x] **Giro 8** (password dimenticata e reset): fatto da Russo il 14/12 sul branch `feat/rf-04-login` (commit `79f21a9`), insieme allo store della sessione, alla guard del router e alle pagine Accedi, Password dimenticata, Reimposta password e cambio password (`1d8fb92`, `6de1377`). Da provare dal vivo con Mailpit.
- [ ] **Dire a Russo**:
  - la PR #4 è andata in `main` invece che in `develop`: serve una PR `main` → `develop` (o la apriamo noi) e le prossime vanno su `develop`;
  - nel nostro branch: codici di errore suoi (inglese, `apiError()`) adottati anche per RF-04; regola password comune in `auth/password.rules.ts` (**ora serve la maiuscola**) usata anche da `RegisterDto` e dal suo `register-form.ts`; `@Public()` aggiunto alle sue rotte; il suo spec del servizio ora si chiama `auth.service.register.spec.ts`;
  - le sue rotte future vanno chiuse di default (guard globale): per aprirne una serve `@Public()`.
- [ ] In sviluppo locale (`pnpm dev`) Mailpit non espone la porta SMTP 1025 sul PC: servirà aggiungerla all'override quando useremo le email.
