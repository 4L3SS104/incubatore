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
- [ ] Filtri e paginazione funzionano lato server
- [ ] Sospeso = sessioni chiuse subito e login bloccato con messaggio
- [ ] Regole "non me stesso" e "almeno un admin" garantite dal backend
- [ ] Domini disattivati non permettono più la registrazione
