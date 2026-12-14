# RF-11 · Inviti a un ruolo

> **Passi del Gantt:** 3.4 · 4.3 · **Pagine:** U6 Profilo (bottone "Invita"), U8 Casella › Inviti, M1 "Le mie richieste", modale "Invita nel progetto" · **Wireframe:** `06-profilo-altra-persona.png`, `07-casella-notifiche.png`, `08-modale-le-mie-richieste.png`

## Cosa chiede
Il proprietario invita una persona su un ruolo; la persona accetta o rifiuta. È lo specchio della candidatura (RF-10).

## Decisioni già prese
- **"Invita" solo dal profilo** (non dalla card della ricerca), visibile solo se chi guarda possiede almeno un progetto con ruoli aperti.
- Modale: progetto (solo i miei con ruoli aperti) → ruolo → messaggio facoltativo. **Avviso, non blocco,** se la persona è 🔴 o è già invitata.
- Niente inviti doppi (stessa persona e ruolo in attesa) e niente inviti a chi è già membro.
- Stessi stati della candidatura, scadenza **14 giorni**. Il proprietario può **ritirare**.
- Accettato → entra nel team, log `INGRESSO`, ricalcolo dei posti.
- Notifiche: `INVITO_RICEVUTO` (invitato), `INVITO_ACCETTATO/RIFIUTATO` (chi ha invitato), `INVITO_SCADUTO/ANNULLATO` (invitato e chi ha invitato).

## Dati (Prisma)
`Invitation` (roleId, invitedUserId, invitedById, message, status, expiresAt).

## Backend · passi
1. `POST /api/roles/:roleId/invitations` `{ userId, message? }` (solo proprietario) → risposta con `warnings: ['NON_DISPONIBILE']` se serve.
2. `POST /api/invitations/:id/withdraw` (proprietario), `POST /api/invitations/:id/accept|reject` (invitato).
3. `GET /api/me/invitations/received?status=`, `GET /api/me/invitations/sent?status=`.
4. `GET /api/me/projects/invitable` (miei progetti con ruoli aperti, per la modale).
5. Stessa logica di scadenza e transazione della candidatura (riusare il codice comune).

## Frontend · passi
1. Modale "Invita nel progetto" (`Select` progetto → `Select` ruolo → `Textarea`, `Message` di avviso).
2. Casella › Inviti ricevuti (Accetta / Rifiuta / Vedi progetto, filtro in attesa / tutti).
3. M1 › Inviti inviati (Ritira). Nel dettaglio progetto, scheda Candidature: inviti inviati in attesa.

## Test
- Unitario: invito doppio → 409; invito a un membro → errore; solo l'invitato può accettare.

## Fatto quando
- [x] Bottone Invita visibile solo a chi ha progetti con ruoli aperti
- [x] Avviso per persona 🔴, ma l'invito parte
- [x] Accettazione → membro del team, posti aggiornati, notifica a chi ha invitato

## Scelte fatte nell'implementazione
- **Stesso codice della candidatura** (`src/requests/`): scadenza, blocco del ruolo e ingresso nel team sono condivisi (vedi RF-10).
- **Chi si può invitare**: persona attiva, non admin, non sé stessi (400 `USER_NOT_INVITABLE`), non già nel team (409 `ALREADY_MEMBER`). Un invito in attesa per persona e ruolo (indice unico parziale → 409 `ALREADY_INVITED`).
- **Avvisi, non blocchi**: la risposta di `POST /roles/:roleId/invitations` ha `warnings`: `NON_DISPONIBILE` (disponibilità effettiva) e `ALREADY_INVITED_TO_PROJECT` (già invitata su un altro ruolo dello stesso progetto). La modale li mostra anche prima dell'invio.
- **Modale "Invita nel progetto"**: `GET /api/me/projects/invitable?userId=` dà i miei progetti non conclusi con ruoli aperti e posti liberi, e segna i ruoli dove la persona è già invitata e i progetti dove è già nel team (opzioni disabilitate).
- **Ritiro**: lo fa il proprietario attuale del progetto (anche dopo un passaggio di proprietà, RF-12). Non manda notifiche.
- **Solo l'invitato risponde**: chi ha invitato riceve 403, gli altri 404. Accettando, il log `INGRESSO` ha come autore l'invitato.
- **Scadenza**: `INVITO_SCADUTO` va a invitato e a chi ha invitato (job orario, vedi RF-10).

