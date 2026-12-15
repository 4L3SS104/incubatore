# RF-12 · Gestione dei membri del progetto

> **Passi del Gantt:** 3.4 · 4.2 · **Pagine:** U3 Dettaglio › Team e Storico, modali `ReasonDialog` e "Passa proprietà"

## Cosa chiede
Il proprietario gestisce il team: rimuove membri, passa la proprietà; i membri possono uscire. Tutto è tracciato.

## Decisioni già prese
- **Rimuovere** un membro, **uscire**, **passare la proprietà**: **motivazione obbligatoria** per tutte e tre.
- Ogni azione va in `project_logs` (chi, cosa, quando, perché). Lo storico lo vedono **membri attivi, proprietario e admin** (non gli ex membri).
- Rimozione: notifica `MEMBRO_RIMOSSO` al rimosso; il posto si libera e il ruolo torna `APERTO` da solo.
- Uscita: notifica `MEMBRO_USCITO` a **tutti** i membri attivi, proprietario compreso. Il proprietario **non può uscire** se prima non passa la proprietà.
- Passaggio di proprietà: solo a un **membro attivo**; notifica `PROPRIETA_PASSATA` al nuovo proprietario e ai membri.
- Niente di tutto questo se il progetto è `CONCLUSO`.
- Gli ex membri restano visibili nella sezione "Ex membri" con il ruolo avuto (`leftAt` valorizzato, non si cancellano righe).

## Dati (Prisma)
`ProjectMember` (joinedAt, leftAt, roleId), `ProjectLog` (action, actorId, targetUserId, reason).

## Backend · passi
1. `DELETE /api/projects/:id/members/:userId` `{ reason }` (proprietario).
2. `POST /api/projects/:id/leave` `{ reason }` (membro, non proprietario).
3. `POST /api/projects/:id/transfer-ownership` `{ userId, reason }`.
4. `GET /api/projects/:id/members` (attivi + ex).
5. Dopo ogni azione: log + notifiche + `RoleSeatsService.recalculate` (RF-09), tutto in transazione.

## Frontend · passi
1. Scheda Team: membri attivi con ruolo, `Menu` sulla riga (Rimuovi), sezione "Ex membri".
2. `ReasonDialog` (componente comune), modale "Passa proprietà" (scelta del membro + motivo).
3. Bottone "Esci dal progetto" per i membri; scheda Storico con `Timeline`.

## Test
- Unitario: il proprietario non può uscire; passaggio a un non membro → errore; motivazione vuota → 400; ex membro non vede lo storico.

## Fatto quando
- [x] Le tre azioni chiedono sempre il motivo (frontend **e** backend)
- [x] Lo storico mostra chi, cosa, quando, perché
- [x] Posti e stato del ruolo si aggiornano da soli

## Scelte fatte nell'implementazione
- **Rotte**: `GET /api/projects/:id/members` (`{ active, past }`: attivi dal primo entrato, ex membri dal più recente con il ruolo avuto e `leftAt`), `DELETE /api/projects/:id/members/:userId`, `POST /api/projects/:id/leave`, `POST /api/projects/:id/transfer-ownership` (`{ userId, reason }`). Le azioni rispondono 204; il frontend ricarica il dettaglio.
- **Motivazione** con il `RequiredReasonDto` comune: 400 `REASON_REQUIRED` anche con soli spazi. Nel frontend la chiede `ReasonDialog` (con uno slot per la scelta del nuovo proprietario).
- **Una transazione per azione** in `MembersService`: `leftAt` (nessuna riga cancellata), riga nello storico (`RIMOZIONE`, `USCITA`, `PASSAGGIO_PROPRIETA` con il motivo), `RoleSeatsService.recalculate` con `reopenIfFree` (un ruolo pieno torna `APERTO`), notifiche.
- **Concorrenza**: `leftAt` e `ownerId` si aggiornano solo se la situazione è ancora quella letta (`updateMany` con la condizione nel `where`): due click insieme non producono due uscite né due passaggi.
- **Regole**: il proprietario non esce e non si rimuove (409 `CANNOT_REMOVE_OWNER`, prima passa la proprietà); proprietà solo a un membro attivo diverso da sé (404 `MEMBER_NOT_FOUND`, 409 `ALREADY_OWNER`); niente su un progetto `CONCLUSO` (409); solo il proprietario rimuove e passa la proprietà (403).
- **Dopo il passaggio di proprietà il vecchio proprietario resta nel team** (senza ruolo) e può uscire quando vuole, con il suo motivo.
- **Notifiche**: `MEMBRO_RIMOSSO` al rimosso; `MEMBRO_USCITO` ai membri rimasti (proprietario compreso); `PROPRIETA_PASSATA` al nuovo proprietario e agli altri, con `newOwnerId` e `newOwnerName` (per "ora è tua"). Mai a chi fa l'azione. Il motivo è nel payload.
- **Storico**: lo vedono membri attivi, proprietario e admin; un ex membro riceve 403 (`ProjectAccess.team` di RF-08).
- **Interfaccia** (stile del riquadro "Team" del frame Figma D2): scheda Team con i membri attivi (avatar, nome, ruolo o "Proprietario", menu ⋯ con "Rimuovi dal team"), sezione "Ex membri" con ruolo e data di uscita, bottone "Esci dal progetto" per i membri; "Passa proprietà" nella colonna "Gestisci il progetto" del proprietario. Quali azioni mostrare lo decide `team-actions.ts` (funzioni pure, testate) dai permessi calcolati dal backend.
- **Accessibilità**: la `Select` di PrimeVue senza scelta usa il segnaposto come `aria-label`, che prevale sulla `<label for>`: aggiunto `aria-labelledby` (anche nella `MultiSelect` delle competenze di Esplora).
