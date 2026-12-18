# RF-01 · Registrazione con email della scuola

> **Passi del Gantt:** 3.1 (backend auth) · 4.1 (pagine di accesso) · **Pagine:** A2 Registrati, A3 Verifica email · **Wireframe:** non disegnate (usare lo stile di `wireframe/chiaro/00-leggimi-palette.png`)

## Cosa chiede
Ci si registra solo con un'email di un **dominio ammesso** (tabella `allowed_email_domains`). Dopo la registrazione l'account è `IN_ATTESA`: serve la **verifica dell'email** e poi l'**approvazione dell'admin** (RF-02).

## Decisioni già prese
- Campi: nome, cognome, email, password, conferma password, percorso di studio (facoltativo).
- Password: **8–128 caratteri**, con almeno **una maiuscola, un numero e un carattere speciale** (né lettera, né numero, né spazio: es. `! ? # @ . _ -`). Stessa regola per cambio e reset della password (RF-04). Controllata nel backend (`@PasswordRules()` in `auth/password.rules.ts`, usata da `RegisterDto` e dai DTO di RF-04) e nel form (`register-form.ts`).
- Password con **argon2**. Ruolo iniziale `STUDENTE` (il Docente lo assegna l'admin, RF-03).
- Email di verifica con token monouso (`auth_tokens`, tipo `VERIFICA_EMAIL`), salvato come **hash**, con scadenza (24 h).
- In sviluppo le email arrivano su **Mailpit** (http://localhost:8025).
- Messaggio dopo la registrazione: "Ti abbiamo mandato un'email di verifica. Dopo la verifica l'account dovrà essere approvato dalla segreteria".

## Dati (Prisma)
`User` (status `IN_ATTESA`, `emailVerifiedAt`), `AllowedEmailDomain`, `AuthToken`, `StudyPath`.

## Backend · passi
1. Creare `src/mail/` (`MailModule` + `MailService` con nodemailer verso SMTP da `.env`, Mailpit in locale). Testi delle email in italiano in un file a parte.
2. Creare `src/auth/` (`AuthModule`, `AuthController`, `AuthService`) se non esiste ancora.
3. `POST /api/auth/register` — DTO con `class-validator`; controlla dominio attivo (dopo la `@`, minuscolo), email unica, hash argon2, crea utente `IN_ATTESA`, crea token e manda l'email.
4. `POST /api/auth/verify-email` `{ token }` — imposta `emailVerifiedAt`, consuma il token. Errori distinti: scaduto, già usato, non valido.
5. `POST /api/auth/resend-verification` `{ email }` — risposta sempre uguale (non rivela se l'email esiste).
6. `GET /api/study-paths` (pubblico, solo attivi) per il menu a tendina.
7. Decoratori `@ApiTags`, `@ApiOperation`, `@ApiResponse` su ogni rotta (OpenAPI).

## Frontend · passi
1. `pages/auth/RegisterPage.vue`: form con `InputText`, `Password` (con indicatore di forza), `Select` del percorso, `Message` per gli errori. Dopo l'invio mostra la conferma nella stessa pagina.
2. `pages/auth/VerifyEmailPage.vue`: legge `?token=`, chiama l'API, mostra l'esito e "in attesa di approvazione"; se scaduto, tasto "Reinvia email".
3. Tutti i testi in `src/i18n/it.json` (chiavi `auth.register.*`).

## Permessi
Solo ospiti (`meta.guest`). Un utente loggato viene mandato alla home.

## Test
- Unitario: dominio non ammesso → errore; email già usata → errore; token scaduto → errore.
- E2E: passo 1 di `e2e/tests/percorso-principale.spec.ts` (togliere `test.fixme`).

## Fatto quando
- [x] Registrazione rifiutata per dominio non ammesso, con messaggio chiaro
- [x] Email di verifica visibile su Mailpit e link funzionante
- [x] L'account resta `IN_ATTESA` e non può fare login finché l'admin non approva
- [x] Rotte documentate in Swagger (`/api/docs`)
- [x] Testi solo in `it.json`, form accessibile (label, errori letti dal lettore di schermo)

## Aggiornamento del 18/12/2026
Confronto con la consegna ufficiale: mancavano questi punti.
- **Informativa sulla privacy (RN-05)**: pagina pubblica `/privacy` e casella obbligatoria nel form. Il backend rifiuta la registrazione senza `acceptPrivacy: true` (400 `PRIVACY_NOT_ACCEPTED`) e salva la data in `User.privacyAcceptedAt`.
