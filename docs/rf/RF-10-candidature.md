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
- [x] Tutti i 6 stati raggiungibili e notificati (`RITIRATA` non manda notifiche: il §6 non la prevede)
- [x] I membri non vedono le candidature ricevute
- [x] Accettato = compare nella scheda Team e nella scheda Progetti del suo profilo

## Scelte fatte nell'implementazione
- **Modulo `src/requests/`** per RF-10 e RF-11 insieme: stessa scadenza, stesso ingresso nel team.
- **Ingresso nel team in un solo punto** (`MembershipService.join`): controlla ruolo `APERTO` con posti liberi, progetto non concluso, persona attiva e non già nel team; crea la riga in `project_members`, scrive `INGRESSO` nel log e chiama `RoleSeatsService.recalculate` (RF-09). Se il ruolo si riempie si chiude e le altre richieste in attesa diventano `ANNULLATA` con notifica.
- **Accettazione concorrente**: il ruolo si blocca con `SELECT … FOR UPDATE` **prima** di toccare la richiesta (stesso ordine per tutti, niente deadlock). Provato dal vivo: due accettazioni contemporanee sull'ultimo posto danno sempre un 200 e un 409, e entra una persona sola.
- **Chi entra nel team** perde le altre richieste in attesa sullo stesso progetto (diventano `ANNULLATA` senza notifica: ora è nel team).
- **Scadenza a 14 giorni**: lo stato effettivo si calcola in lettura (in attesa oltre la scadenza = `SCADUTA`), e un job **ogni ora** (`@nestjs/schedule`) registra `SCADUTA` e manda `CANDIDATURA_SCADUTA`. Accettare o rifiutare una richiesta scaduta → 409 `REQUEST_EXPIRED`.
- **Una candidatura in attesa per ruolo**: indice unico parziale nel DB → 409 `ALREADY_APPLIED`. Una candidatura scaduta ma non ancora registrata non blocca la nuova.
- **Risposte**: il proprietario attuale accetta o rifiuta (il candidato riceve 403, gli altri 404); il messaggio di risposta è facoltativo e arriva nella notifica. Il candidato ritira finché è in attesa; il ritiro non manda notifiche.
- **Progetto nascosto** dalla moderazione: non ci si candida (404 come per chi non lo vede).
- **Liste**: `GET /api/me/applications?status=` (M1), `GET /api/me/received-applications` (Casella), `GET /api/projects/:id/applications` (scheda Candidature, con gli inviti inviati in attesa), `GET /api/me/requests/summary` (contatori). Il dettaglio progetto restituisce anche `myApplications` ("Candidatura inviata · Ritira") e `pendingApplications` (badge della scheda, solo per il proprietario).
- **Candidature ricevute**: per ogni candidato le competenze richieste dal ruolo col suo livello, ✓ se basta, e "dimostrata" se ha una prova.
- **Casella**: schede Notifiche (arriva con RF-15), Inviti, Candidature. Il bottone "Scrivi" (chat) arriva con la chat.
- **E2E**: i passi 4 e 5 sono attivi. Al primo login il nuovo studente trova l'onboarding e fa "Salta".

