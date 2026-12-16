# Extra · Chat diretta con immagini e file (idea 8)

> **Non è un RF obbligatorio.** Si fa **dopo** RF-01…16 (passi del Gantt 3.6 e 4.4). Se manca tempo, il ripiego è l'aggiornamento ogni 10 s senza WebSocket.
> **Pagine:** U10 Chat, U11 Conversazione · **Wireframe:** `11-chat-lista.png`, `12-conversazione.png`, `13-invio-immagini-file.png`, `D4-chat-desktop.png`

## Decisioni già prese
- Solo chat **dirette tra due persone** (una conversazione per coppia), **niente chat di team**. L'admin non chatta.
- Allegati: immagini JPG/PNG/WebP fino a **5 MB**, file PDF/Office/ZIP/TXT fino a **10 MB**, **max 5** per messaggio. Scaricabili **solo dai due partecipanti**.
- Allegati caricati prima con `POST /api/attachments` (multipart), poi inviati con il messaggio `POST /api/conversations/:id/messages`. Il WebSocket (`src/chat/chat.gateway.ts`, Socket.IO, autenticato con l'access token, una stanza per conversazione) serve **solo a ricevere**.
- Scheda di contesto "Riguardo a: ruolo · progetto" quando la chat nasce da candidatura, invito o progetto.
- Contatore separato sull'icona Chat (conversazioni con non letti); **niente campanella** per i messaggi.
- Modifica ed eliminazione dei propri messaggi ("Messaggio eliminato"); segnalazione dei messaggi altrui (RF-16). Persona sospesa → banner "Non puoi più scrivere a questa persona".
- Ultimi 30 messaggi, i precedenti con lo scroll in alto (cursore). `aria-live="polite"` sui nuovi.

## Versione base (16/12)
Fatta solo la parte di testo: `POST /api/conversations` (apre la chat, una per coppia), `GET /api/conversations` (lista con non letti), `GET/POST /api/conversations/:id/messages` (ultimi 30 con cursore, invio 1–2000 caratteri), `POST /api/conversations/:id/read`, `GET /api/conversations/unread-count`. Pagine U10–U11 in `ChatPage.vue`, bottone «Messaggio» sul profilo, Chat nella barra in basso al posto di Casella (che si apre dalla campanella). Persona sospesa: banner e 409 `CHAT_USER_NOT_ACTIVE`.

Non fatti: allegati, modifica ed eliminazione, segnalazione dalla chat, silenzia/archivia, scheda «Riguardo a», bottone «Scrivi» su candidature e progetti.

## Fatto quando
- [x] Messaggi in tempo reale tra due browser
- [ ] Limiti di tipo e peso controllati dal backend (`src/storage/file-type.ts`)
- [ ] Un terzo utente non può scaricare gli allegati
