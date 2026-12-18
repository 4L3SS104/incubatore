# ADR-006: Immagini e file su volume Docker

- **Stato:** Accettata
- **Data:** 2026-12-10

## Contesto
Servono immagini per avatar, progetti e prove delle competenze, e immagini e file come allegati della chat diretta. Gli allegati della chat sono privati.

## Decisione
- File salvati nel **volume Docker `uploads`** (`UPLOAD_DIR`), in sottocartelle per tipo (`avatars/`, `projects/`, `proofs/`, `chat/<conversationId>/`).
- Nome su disco = **UUID**; nel DB solo il percorso relativo (e per gli allegati: nome originale, tipo, peso).
- Tipo controllato dal **contenuto** (magic number), non dal nome: immagini JPG/PNG/WebP fino a 5 MB, file PDF/DOCX/XLSX/PPTX/ZIP/TXT fino a 10 MB, massimo 5 allegati per messaggio.
- Avatar, copertine e prove si aprono con un **URL firmato** (HMAC con scadenza di 1–2 giorni), creato dall'API per chi ha fatto l'accesso: il tag `<img>` non può mandare il token. Aggiunto il 18/12/2026.
- Nessuna cartella pubblica: gli allegati si scaricano da `GET /api/attachments/:id`, che controlla che chi chiede sia un partecipante (o l'admin su un messaggio segnalato).

## Alternative considerate
- **MinIO / S3:** più scalabile, ma un servizio in più da gestire per una demo su un solo server.

## Conseguenze
Backup = backup del volume `uploads` insieme al database. Passare a S3 in futuro vuol dire cambiare solo `StorageService`.
