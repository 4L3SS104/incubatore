# RF-10 · Candidature a un ruolo

> **Passi del Gantt:** 3.4 · 4.3 · **Pagine:** U3 Dettaglio, U8 Casella › Candidature, M1 "Le mie richieste", modale "Candidati" · **Wireframe:** `03-esplora-ruoli-aperti.png`, `05-dettaglio-progetto-visitatore.png`, `07-casella-notifiche.png`, `08-modale-le-mie-richieste.png`, `D2-dettaglio-progetto-desktop-candidature.png`

## Cosa chiede
Un utente si candida a un ruolo aperto con un messaggio; il proprietario accetta o rifiuta.

## Decisioni già prese
- Ci si candida se: ruolo `APERTO` con posti liberi, progetto non `CONCLUSO`, non si è già membri, **nessuna candidatura già in attesa** per quel ruolo.
- Stati (`RequestStatus`): `IN_ATTESA` → `ACCETTATA` / `RIFIUTATA` / `RITIRATA` / `SCADUTA` (**14 giorni**) / `ANNULLATA`.
- Le candidature ricevute le vede **solo il proprietario** (non i membri).
- Accettata → il candidato entra nel team (`project_members`, log `INGRESSO`) e si ricalcolano i posti (RF-09).
- Risposta con messaggio facoltativo. Il candidato può **ritirare** finché è in attesa.
- Dopo l'invio, al posto di "Candidati" c'è "Candidatura inviata · Ritira".
- Notifiche: `CANDIDATURA_RICEVUTA` (proprietario), `CANDIDATURA_ACCETTATA/RIFIUTATA`, `CANDIDATURA_SCADUTA/ANNULLATA` (candidato).

## Dati (Prisma)
`Application` (roleId, userId, message, status, expiresAt, responseMessage).

## Backend · passi
1. `src/requests/` (o `applications/`): `POST /api/roles/:roleId/applications` `{ message }`.
2. `POST /api/applications/:id/withdraw` (candidato), `POST /api/applications/:id/accept|reject` `{ message? }` (proprietario).
3. `GET /api/me/applications?status=` (inviate, per M1); `GET /api/me/received-applications` (Casella, tutti i miei progetti); `GET /api/projects/:id/applications` (scheda Candidature).
4. Scadenza: job giornaliero (`@nestjs/schedule`) che porta a `SCADUTA` le richieste con `expiresAt < now` e notifica.
5. Accettazione in **transazione** con controllo dei posti (evitare due accettazioni sull'ultimo posto).

## Frontend · passi
1. Modale "Candidati" (ruolo già scelto, competenze richieste, messaggio).
2. Scheda Candidature nel dettaglio (`DataTable` per ruolo, Accetta / Rifiuta, "Scrivi" → chat).
3. Casella › Candidature ricevute; modale **M1 "Le mie richieste"** (`Dialog`, a tutto schermo su mobile, apribile con `?richieste=1`).
4. Componente `StatusTag` per gli stati.

## Test
- Unitario: doppia candidatura → 409; candidatura su ruolo pieno → errore; scadenza a 14 giorni; accettazione concorrente sull'ultimo posto.
- E2E: passi 4 e 5 del percorso principale (candidatura → accettazione).

## Fatto quando
- [ ] Tutti i 6 stati raggiungibili e notificati
- [ ] I membri non vedono le candidature ricevute
- [ ] Accettato = compare nella scheda Team e nella scheda Progetti del suo profilo
