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
- [ ] Le tre azioni chiedono sempre il motivo (frontend **e** backend)
- [ ] Lo storico mostra chi, cosa, quando, perché
- [ ] Posti e stato del ruolo si aggiornano da soli
