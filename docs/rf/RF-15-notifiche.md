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

I tipi `CANDIDATURA_SCADUTA`, `CANDIDATURA_ANNULLATA`, `INVITO_SCADUTO`, `INVITO_ANNULLATO` sono già nell'enum `NotificationType` (migrazione `20261211140000_notifiche_scadenze_profilo_nascosto`).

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
- [x] Tutti gli eventi della tabella §6 generano la notifica giusta: candidature, inviti, scadenze e annullamenti, stato ed eliminazione del progetto, team (`MEMBRO_RIMOSSO`, `MEMBRO_USCITO`, `PROPRIETA_PASSATA`), account e competenze
- [x] Contatore corretto e "Segna tutte come lette"
- [x] Nessun testo di notifica salvato nel DB

## Scelte fatte nell'implementazione
- **Rotte**: `GET /api/me/notifications?cursor=&limit=&unread=` (dalla più recente, cursore su data e id, limite fino a 50, con `unreadCount`), `GET /api/me/notifications/unread-count`, `POST /api/me/notifications/:id/read`, `POST /api/me/notifications/read-all`. Ognuno vede e segna solo le sue (una notifica di un altro dà 404). Valgono anche per l'admin.
- **Contatore**: polling ogni 45 secondi, più un aggiornamento quando la scheda del browser torna visibile e a ogni cambio di pagina. Niente WebSocket: la chat non c'è ancora.
- **Testi e link** in un solo file, `components/notifications/format.ts`; testi in `it.json` (`notifications.types.*`). Un test controlla che ogni `NotificationType` abbia il suo testo. Casi particolari: gli annullamenti mostrano la causa (ruolo al completo, ruolo chiuso, progetto concluso); il passaggio di proprietà ha un testo diverso per il nuovo proprietario; la competenza approvata con un altro nome mostra entrambi. Motivazione o messaggio di risposta compaiono sotto il testo.
- **Dove porta il click**: candidature e inviti ricevuti → Casella sulla scheda giusta; account approvato → Home; competenze → Modifica profilo; progetto eliminato e account rifiutato → nessun link; tutto il resto → il progetto.
- **Campanella** nella barra in alto per tutti (admin compreso), con il disegno in SVG (PrimeIcons non è installato). Il contatore è nel nome accessibile del pulsante ("Notifiche, 3 non lette") e una regione `aria-live` annuncia quando ne arrivano di nuove. Non letta = sfondo evidenziato, pallino e testo in grassetto, più "Non letta" per i lettori di schermo.
- **Casella**: la scheda Notifiche ora è la prima e quella di default.

## Aggiornamento del 18/12/2026
Confronto con la consegna ufficiale: mancavano questi punti.
- **Nuovi account per gli admin**: tipo `NUOVA_REGISTRAZIONE` (vedi RF-02).
