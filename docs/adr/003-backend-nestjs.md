# ADR-003: Backend con NestJS, OpenAPI e WebSocket

- **Stato:** Accettata
- **Data:** 2026-12-10

## Contesto
Servono un'API REST documentata (OpenAPI), controlli di permesso per ruolo e per progetto, e messaggi in tempo reale per la chat diretta.

## Decisione
- **NestJS** su Node 22 con TypeScript: moduli, dependency injection, guard per i ruoli (`@Roles('ADMIN')`) e per il progetto (proprietario/membro).
- **@nestjs/swagger** per generare la documentazione su `/api/docs`.
- **class-validator** per validare i DTO (`whitelist`, campi extra rifiutati).
- **WebSocket con Socket.IO** (`@nestjs/websockets`) solo per *ricevere* i messaggi della chat: si inviano con l'API REST, così validazione, permessi e allegati passano da un solo punto. Il socket si autentica con lo stesso access token.

## Alternative considerate
- **Express puro:** meno struttura, guard e documentazione da scrivere a mano.
- **Polling al posto del WebSocket:** resta come ripiego (ogni 10 s) se il socket non si connette.

## Conseguenze
Tutte le rotte sono sotto `/api`. In sviluppo il backend gira con SWC (supporta i decorator di Nest), in produzione è compilato con `tsc`.
