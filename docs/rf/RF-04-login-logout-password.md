# RF-04 · Login, logout e gestione della password

> **Passi del Gantt:** 3.1 · 4.1 · **Pagine:** A1 Accedi, A4 Password dimenticata, A5 Reimposta password, U7 Modifica profilo › Account · **ADR:** `docs/adr/005-autenticazione-jwt.md`

## Cosa chiede
Accesso con email e password, uscita, recupero e cambio della password.

## Decisioni già prese (ADR 005)
| Token | Durata | Dove sta |
|---|---|---|
| Access JWT | 15 min | memoria del frontend (store Pinia `stores/auth.ts`), header `Authorization: Bearer` |
| Refresh | 7 giorni | cookie **httpOnly**, `SameSite=Strict`, path `/api/auth`; nel DB solo l'**hash**; **ruotato** a ogni uso |

- Riuso di un refresh già ruotato = furto sospetto → revocare tutta la famiglia di token.
- Errori in chiaro al login: credenziali errate, troppi tentativi, in attesa di approvazione, rifiutato (con motivo), sospeso, email non verificata.
- Password dimenticata: risposta **sempre uguale** ("se l'email esiste ti abbiamo scritto").
- Reimpostazione o cambio password = **chiusura di tutte le sessioni**.
- Limite tentativi sul login (es. `@nestjs/throttler`).

## Dati (Prisma)
`User.passwordHash`, `RefreshToken`, `AuthToken` (tipo `RESET_PASSWORD`).

## Backend · passi
1. `@nestjs/jwt` + `@nestjs/passport` (strategia JWT). Segreti da `.env` (`src/config/env.ts`).
2. Guard globale `JwtAuthGuard` + decoratore `@Public()`; guard `RolesGuard` + decoratore `@Roles()`; decoratore `@CurrentUser()`.
3. `POST /api/auth/login` → access token nel body, refresh nel cookie.
4. `POST /api/auth/refresh` → ruota il refresh, nuovo access token.
5. `POST /api/auth/logout` → revoca il refresh corrente, cancella il cookie.
6. `POST /api/auth/forgot-password`, `POST /api/auth/reset-password` `{ token, password }`.
7. `POST /api/auth/change-password` `{ current, new }` (utente loggato).
8. `GET /api/auth/me` → utente corrente (ruolo, stato, `onboardingDoneAt`, `avatarUrl`).

## Frontend · passi
1. `api/client.ts`: aggiunge il Bearer; su 401 prova **una** volta `/auth/refresh` e ripete la richiesta; se fallisce → `/accedi?redirect=…`.
2. `stores/auth.ts`: login, logout, refresh all'avvio (spinner finché non risponde).
3. `router/guard.ts`: `meta.guest`, `meta.auth`, `meta.roles`, onboarding al primo accesso, admin → `/admin` dopo il login (c'è già `guard.spec.ts` da estendere).
4. Pagine `LoginPage`, `ForgotPasswordPage`, `ResetPasswordPage`; cambio password in `ProfileEditPage` › Account.

## Test
- Unitario: rotazione del refresh; riuso di un refresh vecchio revoca tutto; login di un `SOSPESO` → errore giusto.
- Unitario frontend: `guard.spec.ts`.
- E2E: il login viene usato in tutti i passi del percorso principale.

## Fatto quando
- [x] Ricaricando la pagina si resta loggati (refresh dal cookie)
- [x] Logout cancella il cookie e revoca il token nel DB
- [x] Reset password via Mailpit funziona e chiude le altre sessioni
- [x] Ogni stato dell'account ha il suo messaggio al login

## Aggiornamento del 18/12/2026
Confronto con la consegna ufficiale: mancavano questi punti.
- **Link di recupero creato dall'admin**: `POST /api/admin/users/:id/password-link`, per account attivi e non per sé stessi. Vale 24 ore, si usa una volta, annulla i precedenti. Si vede solo nella risposta: nel DB va l'hash del token.
- Il recupero da soli via email resta: i due modi usano lo stesso tipo di token.
- **Informativa**: chi ha un account creato da un admin la accetta nella pagina Reimposta password (400 `PRIVACY_NOT_ACCEPTED` se manca; il link resta valido).
