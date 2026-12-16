# RF-03 · Gestione degli utenti (admin)

> **Passi del Gantt:** 3.2 · 4.4 · **Pagine:** AD3 Gestione utenti, AD4 Domini email, AD7 Log admin

## Cosa chiede
L'admin vede tutti gli utenti, cambia il ruolo, sospende e riattiva gli account, gestisce i domini email ammessi.

## Decisioni già prese
- Ruoli: `STUDENTE` ↔ `DOCENTE` ↔ `ADMIN`. **Docente = stessi permessi dello Studente**, cambia solo il tag "Docente".
- Sospensione con **motivazione obbligatoria**; revoca **immediata** dei refresh token (logout ovunque).
- Un admin **non** può sospendere o declassare sé stesso, e deve restare **almeno un admin attivo** (pulsanti disattivati con spiegazione).
- Domini: aggiungi, attiva/disattiva (mai cancellare). La pagina domini può diventare una scheda di AD3 [da confermare].
- Ogni azione nel log admin.

## Dati (Prisma)
`User.role`, `User.status`, `RefreshToken.revokedAt`, `AllowedEmailDomain.active`, `AdminAuditLog` (`RUOLO_CAMBIATO`, `ACCOUNT_SOSPESO`, `ACCOUNT_RIATTIVATO`, `DOMINIO_MODIFICATO`).

## Backend · passi
1. `GET /api/admin/users?role=&status=&q=&page=` — paginazione **lato server**.
2. `PATCH /api/admin/users/:id/role` `{ role }` — controlli su sé stessi e ultimo admin.
3. `POST /api/admin/users/:id/suspend` `{ reason }` e `POST /api/admin/users/:id/reactivate`; alla sospensione revocare tutti i refresh token.
4. `GET/POST /api/admin/domains`, `PATCH /api/admin/domains/:id` `{ active }`.
5. `GET /api/admin/audit-log?adminId=&action=&from=&to=&page=` (sola lettura).
6. La strategia JWT deve rifiutare un access token di un utente non più `ATTIVO` (controllo sullo stato a ogni richiesta, o access token corto: 15 min).

## Frontend · passi
1. `pages/admin/UsersPage.vue`: `DataTable` lazy con filtri, `Tag` per stato e ruolo, `Menu` di riga (Cambia ruolo, Sospendi/Riattiva, Apri profilo).
2. `pages/admin/DomainsPage.vue`: `DataTable` + `ToggleSwitch` + campo per aggiungere.
3. `pages/admin/AuditLogPage.vue`: `DataTable` lazy, `DatePicker` a intervallo, `Select` per azione.
4. Componente comune `ReasonDialog` (motivazione obbligatoria), riusato in RF-12 e RF-16.

## Test
- Unitario: non si può sospendere sé stessi; non si può declassare l'ultimo admin; dopo la sospensione il refresh fallisce.

## Fatto quando
- [x] Filtri e paginazione funzionano lato server
- [x] Sospeso = sessioni chiuse subito e login bloccato con messaggio
- [x] Regole "non me stesso" e "almeno un admin" garantite dal backend
- [x] Domini disattivati non permettono più la registrazione

## Scelte fatte nell'implementazione
- **Rotte**: `GET /api/admin/users` (filtri `role`, `status`, `q`, `page`, `pageSize` fino a 100; la risposta ha anche `activeAdmins`), `PATCH /api/admin/users/:id/role`, `POST /api/admin/users/:id/suspend` (`RequiredReasonDto`), `POST /api/admin/users/:id/reactivate`, `GET/POST /api/admin/domains`, `PATCH /api/admin/domains/:id`, `GET /api/admin/audit-log`.
- **Ricerca**: ogni parola deve stare in nome, cognome o email ("giulia bian" trova Giulia Bianchi).
- **"Non me stesso" e "almeno un admin attivo"** stanno nel backend (409 `CANNOT_TARGET_SELF`, `LAST_ADMIN`). Le righe degli admin attivi si bloccano con `SELECT … FOR UPDATE` e chi agisce viene ricontrollato dentro la transazione: provato dal vivo, due admin che si declassano a vicenda nello stesso momento lasciano sempre un admin attivo (l'altro riceve 403).
- **Sospensione**: solo da `ATTIVO` (409 `USER_NOT_ACTIVE`). Revoca i refresh token; l'access token smette di valere alla richiesta successiva perché la guard JWT legge lo stato dal DB a ogni richiesta (era già così da RF-01). Al login l'utente vede `ACCOUNT_SUSPENDED` con il motivo. Le sue **candidature e gli inviti ricevuti in attesa diventano `ANNULLATA`**, senza notifiche (RF-10/11). I progetti di cui è proprietario restano com'erano.
- **Riattivazione**: solo da `SOSPESO` (409 `USER_NOT_SUSPENDED`); le richieste annullate non tornano. Nessuna notifica né email per sospensione e riattivazione (il §6 non le prevede).
- **Cambio di ruolo**: chi diventa admin perde candidature e inviti ricevuti in attesa, perché l'admin non partecipa ai progetti; le appartenenze ai team e i progetti di cui è proprietario **restano** (decisione del 16/12: il caso è raro, perché la segreteria usa un account suo; farlo uscire in automatico lascerebbe progetti senza proprietario). Stesso ruolo: nessuna modifica e nessuna riga nel log.
- **Domini**: in minuscolo e senza `@`, formato controllato (400 `DOMAIN_INVALID`), doppione 409 `DOMAIN_EXISTS`. Disattivare blocca solo le nuove registrazioni. La pagina Domini resta separata (`/admin/domini`), come nel menu già presente.
- **Log**: ogni azione scrive `RUOLO_CAMBIATO` (con `from`/`to`), `ACCOUNT_SOSPESO` (con il motivo), `ACCOUNT_RIATTIVATO`, `DOMINIO_MODIFICATO` (`AGGIUNTO`, `ATTIVATO`, `DISATTIVATO`). Il filtro per periodo usa giorni interi in ora locale, inviati in UTC.
- **Interfaccia**: i pulsanti disattivati hanno la spiegazione scritta sotto (non solo un tooltip). Su mobile la tabella utenti diventa una lista di schede. `ReasonDialog` era già pronto da RF-02.

