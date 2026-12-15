# RF-16 · Segnalazioni e moderazione

> **Passi del Gantt:** 3.5 · 4.4 · **Pagine:** modale "Segnala" (U3, U6, U11), AD6 Segnalazioni, AD7 Log admin · **Wireframe:** `D3-admin-dashboard.png`

## Cosa chiede
Gli utenti segnalano contenuti inappropriati; l'admin li gestisce.

## Decisioni già prese
- Si segnalano: **progetto**, **profilo**, **prova** di una competenza, **messaggio** della chat. Non il proprio contenuto. **Una segnalazione aperta per contenuto e persona.**
- Modale: motivo (lista) + dettagli facoltativi.
- Coda admin (AD6): contenuto con anteprima e link, chi ha segnalato, motivo, data, quante segnalazioni ha lo stesso contenuto. Lista a sinistra, dettaglio a destra.
- Azioni: **Archivia** · **Nascondi contenuto** (`hiddenAt`; per un profilo: **Nascondi profilo**, si vedono solo nome e "Profilo non disponibile") · **Sospendi autore** (motivazione, come RF-03) · **Ripristina**.
- Messaggi della chat: l'admin vede **solo il messaggio segnalato e i 5 precedenti**, mai la chat intera, e può scaricare l'allegato solo se segnalato.
- Ogni azione nel **log admin**. L'admin non può segnalare.

## Dati (Prisma)
`Report` (targetType, targetId, reporterId, reason, details, status), `hiddenAt` su `Project`, `SkillProof`, `Message`, `AdminAuditLog`.

`User.profileHiddenAt` è già nello schema (migrazione `20261211140000_notifiche_scadenze_profilo_nascosto`).

## Backend · passi
1. `src/reports/`: `POST /api/reports` `{ targetType, targetId, reason, details? }` con i controlli (non proprio, non doppia).
2. Admin: `GET /api/admin/reports?status=&targetType=` (raggruppate per contenuto con conteggio), `GET /api/admin/reports/:id` (anteprima del contenuto; per i messaggi + 5 precedenti).
3. `POST /api/admin/reports/:id/archive`, `…/hide-content`, `…/suspend-author` `{ reason }`, `…/restore`.
4. Applicare `hiddenAt`/`profileHiddenAt` in **tutte** le query pubbliche (feed, ricerca, profilo, chat): meglio un helper unico per i filtri.

## Frontend · passi
1. Componente `ReportDialog` riusato in dettaglio progetto, profilo, prova, messaggio.
2. `pages/admin/ReportsPage.vue`: `DataTable`/`Listbox` + pannello di dettaglio, `Tag`, azioni con `ReasonDialog`.
3. Banner "Nascosto dalla moderazione" per il proprietario; "Profilo non disponibile" sul profilo nascosto.

## Test
- Unitario: non si segnala il proprio contenuto; doppia segnalazione → 409; contenuto nascosto non compare nel feed e nella ricerca; l'admin vede solo 5 messaggi prima.

## Fatto quando
- [x] Tutti e 4 i tipi segnalabili (il messaggio dal backend: il bottone arriva con la chat, che è un extra)
- [x] Nascondere e ripristinare funziona ovunque il contenuto compare
- [x] Ogni azione dell'admin è nel log con il motivo

## Scelte fatte nell'implementazione
- **Migrazione** `segnalazioni_dettagli`: colonna `details` (`reason` è il codice del motivo dalla lista `SPAM`, `LINGUAGGIO_OFFENSIVO`, `CONTENUTO_INAPPROPRIATO`, `FALSO_O_INGANNEVOLE`, `ALTRO`) e 4 **indici unici parziali** `WHERE status = 'APERTA'`: una sola segnalazione aperta per contenuto e persona anche con due richieste insieme; dopo l'archiviazione si può segnalare di nuovo.
- **Rotte**: `POST /api/reports` (Studenti e Docenti); `GET /api/admin/reports?status=&targetType=` (una riga per contenuto con il numero di segnalazioni), `GET /api/admin/reports/:id`, `POST /api/admin/reports/:id/archive` (motivo facoltativo), `…/hide`, `…/suspend-author`, `…/restore` (motivo obbligatorio).
- **Regole**: l'admin non segnala (403); il proprio contenuto no (409 `CANNOT_REPORT_OWN`); solo un contenuto visibile a chi segnala (404 `TARGET_NOT_FOUND`, che non rivela se esiste; per i messaggi: solo di una propria chat).
- **Azioni**: ognuna chiude **tutte** le segnalazioni aperte sullo stesso contenuto (`ARCHIVIATA`, `CONTENUTO_NASCOSTO`, `AUTORE_SOSPESO`) e scrive nel log admin con il motivo (`SEGNALAZIONE_GESTITA`, `CONTENUTO_NASCOSTO`, `CONTENUTO_RIPRISTINATO`); se sono già state gestite → 409. Nascondi usa `hiddenAt` (progetto, prova, messaggio) o `profileHiddenAt` (profilo); i filtri c'erano già in feed, ricerca, dettaglio e profilo. **Sospendi autore riusa la sospensione di RF-03** (sessioni chiuse, richieste annullate, mai l'ultimo admin); se fallisce, le segnalazioni restano aperte.
- **Moderazione diretta** (modello dati §5.2, "da segnalazione o direttamente"): `POST /api/admin/moderation/hide` e `…/restore` `{ targetType, targetId, reason }`, solo admin, motivo obbligatorio, per progetto, profilo e prova. Nascondere chiude anche le eventuali segnalazioni aperte sul contenuto; senza segnalazioni funziona lo stesso. Già nascosto → 409 `ALREADY_HIDDEN`, non nascosto → 409 `NOT_HIDDEN` (anche con due admin insieme), inesistente o progetto eliminato → 404 `TARGET_NOT_FOUND`. I **messaggi** restano moderabili solo da una segnalazione: l'admin non legge le chat. Nell'interfaccia è `ModerateButton`: nel dettaglio progetto (`canModerate`), sul profilo di un'altra persona (non di un altro admin) e su ogni prova.
- **Messaggi della chat**: l'admin vede solo il messaggio segnalato e i 5 precedenti della stessa chat, e gli allegati solo del segnalato (nomi). La chat è un extra non ancora fatto: la segnalazione dei messaggi è pronta nel backend (con i test), il bottone arriva con la chat.
- **Interfaccia**: bottone "Segnala" (`ReportButton`, finestra con il motivo e i dettagli) nel dettaglio progetto (`canReport`), sul profilo di un'altra persona e su ogni prova; mai per l'admin né sul proprio. Pagina **Segnalazioni** (AD6) nello stile delle card della dashboard (frame Figma D3): coda con filtri per stato e tipo, dettaglio con anteprima, autore, segnalazioni ricevute, link al contenuto e azioni con `ReasonDialog`. Le azioni da mostrare le decide `report-format.ts` (funzioni pure, testate).
- Nessuna notifica per segnalazioni e moderazione (§6 non le prevede).
