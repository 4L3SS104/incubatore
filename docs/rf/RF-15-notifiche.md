# RF-15 · Notifiche interne

> **Passi del Gantt:** 3.5 · 4.3 · **Pagine:** U8 Casella › Notifiche, campanella con anteprima · **Wireframe:** `07-casella-notifiche.png`

## Cosa chiede
Gli utenti ricevono notifiche dentro l'app sugli eventi che li riguardano.

## Decisioni già prese
- Nel DB solo **`type` + `payload`** (JSON con id e nomi utili); il **testo lo compone il frontend** con vue-i18n (testi separati dal codice).
- Elenco completo di chi riceve cosa: `docs/modello-dati-e-permessi.md` §6. In breve: candidature, inviti, membri, proprietà, stato e eliminazione del progetto, account, competenze proposte.
- Anche candidature e inviti **scaduti o annullati** generano una notifica, ma **una sola per persona per ruolo** quando se ne annullano tante insieme.
- **La chat non passa dalla campanella**: ha un contatore suo sull'icona Chat.
- Campanella in alto con contatore e `Popover` con le ultime 5, link "Vedi tutte" → `/casella`. Click su una notifica → apre la cosa collegata e la segna come letta. "Segna tutte come lette".
- Account approvato/rifiutato arriva **anche via email** (prima non si può entrare).

## Dati (Prisma)
`Notification` (userId, type, payload, readAt, createdAt).

> ⚠️ Allo schema attuale mancano i tipi `CANDIDATURA_SCADUTA`, `CANDIDATURA_ANNULLATA`, `INVITO_SCADUTO`, `INVITO_ANNULLATO` (decisi l'11/12). Vanno aggiunti all'enum `NotificationType` con una migrazione (`pnpm db:migrate`). C'è già una patch pronta: `setup/docs-schema-ci.patch` nei file di progetto.

## Backend · passi
1. `src/notifications/`: `NotificationsService.notify(userIds, type, payload)` chiamato dagli altri servizi (meglio dentro la stessa transazione dell'evento).
2. `GET /api/me/notifications?cursor=&limit=`, `GET /api/me/notifications/unread-count`.
3. `POST /api/me/notifications/:id/read`, `POST /api/me/notifications/read-all`.
4. Aggiornamento del contatore: polling ogni 30–60 s (semplice) oppure evento sul WebSocket già usato dalla chat.

## Frontend · passi
1. `stores/notifications.ts` (Pinia) con contatore e lista.
2. Campanella: `OverlayBadge` + `Popover`. Mappa `type → chiave i18n` + rotta di destinazione in un solo file (`notifications/format.ts`).
3. `pages/inbox/InboxPage.vue`: `Tabs` Notifiche · Inviti · Candidature con `Badge`, non lette evidenziate.

## Test
- Unitario: ogni evento crea le notifiche ai destinatari giusti (una tabella di test che segue §6); annullamento multiplo → una sola notifica per persona e ruolo.
- Unitario frontend: ogni `type` ha un testo in `it.json`.

## Fatto quando
- [ ] Tutti gli eventi della tabella §6 generano la notifica giusta
- [ ] Contatore corretto e "Segna tutte come lette"
- [ ] Nessun testo di notifica salvato nel DB
