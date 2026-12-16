# Nido

**Nido** è la piattaforma dell'Incubatore ITS: studenti e docenti si trovano per competenze e formano team attorno a progetti e start-up. È uno spazio chiuso, riservato alla scuola.

Project Work di Laboratorio 5, ITS INCOM · Testi & Russo · Licenza [AGPL-3.0](#licenza)

## Avvio rapido (Docker)

Serve solo Docker con Docker Compose.

```bash
cp .env.example .env          # poi cambiate password e segreti JWT
docker compose up --build
```

| Cosa | Indirizzo |
|---|---|
| App | http://localhost:8080 |
| Documentazione API (OpenAPI / Swagger) | http://localhost:8080/api/docs |
| Email di prova (Mailpit) | http://localhost:8025 |

All'avvio il backend applica le migrazioni e lancia il seed (idempotente: si può riavviare senza duplicare dati).

### Account demo

| Ruolo | Email | Password |
|---|---|---|
| Amministratore | `admin@itsincom.it` | `Admin123!` |
| Docente | `docente@itsincom.it` | `Demo123!` |
| Studente | `studente@studenti.itsincom.it` | `Demo123!` |
| Studente | `studente2@studenti.itsincom.it` | `Demo123!` |

Con `SEED_DEMO=true` ci sono anche altre persone (tutte con la password demo), progetti con le foto del file Figma, ruoli, team, prove e qualche candidatura e invito in attesa: ad esempio `luca.verdi@studenti.itsincom.it`, `chiara.conti@studenti.itsincom.it`, `paolo.galli@studenti.itsincom.it` e la docente `sara.neri@itsincom.it`. L'elenco completo è in `apps/backend/prisma/seed-demo.ts`; le foto in `apps/backend/prisma/seed-assets/`.

Le password si cambiano in `.env` (`SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD`). In produzione mettete `SEED_DEMO=false`: il seed crea solo admin, domini ammessi e cataloghi.

### Email vere con Gmail (facoltativo)

Di base le email restano in Mailpit. Per inviarle davvero serve un account Gmail con la verifica in due passaggi e una [password per le app](https://myaccount.google.com/apppasswords). In `.env`:

```bash
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=indirizzo@gmail.com
SMTP_PASSWORD=passwordperleapp              # 16 caratteri, senza spazi
MAIL_FROM="Nido <indirizzo@gmail.com>"      # stesso indirizzo di SMTP_USER
```

Poi `docker compose up -d backend`. I link nelle email usano `APP_URL`: con `localhost` si aprono solo dal PC su cui gira Nido.

### Mettere Nido online

[`docs/deploy.md`](docs/deploy.md) spiega come pubblicarlo da un mini PC di casa (Arch Linux) con HTTPS, senza aprire porte sul router. Da lì in poi ogni merge su `main` lo aggiorna da solo.

Se davanti a nginx c'è un altro proxy (es. Tailscale Funnel), in `.env` mettete `TRUST_PROXY_HOPS=2`, oltre a `APP_URL` e `CORS_ORIGIN` con l'indirizzo pubblico. Il limite ai tentativi di login conta per IP + email: con il numero sbagliato tutti avrebbero lo stesso IP (troppo basso) o chiunque potrebbe fingerne uno diverso (troppo alto).

## Sviluppo in locale

Requisiti: Node 22 (`.nvmrc`), pnpm 10 (`corepack enable`), PostgreSQL 16 (anche solo il servizio `db` di Docker).

```bash
pnpm install
docker compose up -d db                      # solo il database
cp .env.example apps/backend/.env            # DATABASE_URL con host localhost, UPLOAD_DIR=./uploads
pnpm db:migrate                              # migrazioni
pnpm db:seed                                 # admin + dati demo
pnpm dev                                     # backend :3000 + frontend :5173 (proxy /api)
```

| Comando | Cosa fa |
|---|---|
| `pnpm lint` | ESLint su tutto il monorepo |
| `pnpm build` | type check + build di frontend e backend |
| `pnpm test` | test unitari (Vitest) |
| `pnpm e2e` | test end-to-end Playwright (con l'app avviata su :8080) |

## Struttura

```
apps/
  backend/     NestJS + Prisma (API REST su /api)
    prisma/    schema, migrazioni, seed
  frontend/    Vue 3 + Vite + PrimeVue + Vue Router + Pinia + vue-i18n
e2e/           Playwright: registrazione → approvazione → progetto → candidatura → accettazione
docs/adr/      decisioni architetturali (una per scelta)
docs/rf/       un file per requisito RF-01…RF-16, con i passi per implementarlo
docs/wireframe/ schermate esportate da Figma (modalità notte, quella usata dal sito)
```

## Documentazione di progetto

| Documento | Contenuto |
|---|---|
| [`docs/documento-di-progetto.md`](docs/documento-di-progetto.md) | il progetto in breve: obiettivo, requisiti, architettura, organizzazione, rischi |
| [`docs/piano-di-lavoro.md`](docs/piano-di-lavoro.md) | i passi del Gantt fino alla consegna |
| [`docs/rf/`](docs/rf/README.md) | un file per requisito con passi, test e "fatto quando" |
| [`docs/mappa-pagine.md`](docs/mappa-pagine.md) | pagine, rotte e componenti |
| [`docs/modello-dati-e-permessi.md`](docs/modello-dati-e-permessi.md) | ER, stati, permessi, notifiche |
| [`docs/idee-progetto.md`](docs/idee-progetto.md) | idee approvate e decisioni |
| [`docs/deploy.md`](docs/deploy.md) | pubblicazione online, aggiornamenti e backup |
| [`docs/mini-pc.md`](docs/mini-pc.md) | passi da completare sul mini PC, da dare a Claude |
| [`docs/wireframe/`](docs/wireframe/README.md) | wireframe esportati da Figma |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`CLAUDE.md`](CLAUDE.md) | come lavoriamo in due, regole per Claude |

## Scelte tecniche

Ogni scelta è motivata in un ADR in [`docs/adr`](docs/adr):

| Area | Scelta |
|---|---|
| Repository | monorepo pnpm (frontend + backend + e2e) |
| Frontend | Vue 3, Vite, TypeScript, PrimeVue, vue-i18n (testi in italiano separati dal codice) |
| Backend | NestJS, OpenAPI con `@nestjs/swagger`; WebSocket (Socket.IO) predisposto per la chat, un extra non completato |
| Database | PostgreSQL 16 con Prisma; ID UUID, date `timestamptz` esposte in UTC ISO 8601 |
| Autenticazione | JWT: access token 15 min in memoria, refresh token 7 giorni in cookie httpOnly, ruotato e salvato come hash; password con argon2 |
| File e immagini | volume Docker `uploads`; nel DB solo il percorso relativo |
| Test | Vitest (unitari) e Playwright (E2E); CI su GitHub Actions (lint, build, test, E2E); deploy a mano da `main` con `scripts/deploy.sh` |

## Uso dell'intelligenza artificiale

> Dichiarazione richiesta dal regolamento del Project Work. Aggiornata al 16/12/2026.

Abbiamo usato l'IA generativa in modo esteso, in tutte le fasi del progetto. Lo strumento principale è **Claude** di Anthropic, soprattutto con **Claude Code**, che lavora direttamente nel repository.

| Fase | Cosa ha fatto l'IA | Cosa abbiamo fatto noi |
|---|---|---|
| Idee e requisiti | discussione delle idee, stesura dei documenti | scelta delle idee, delle regole e delle priorità |
| Modello dati e permessi | bozza dello schema e della matrice dei permessi | decisioni sui punti aperti |
| Codice (RF-01…RF-16) | gran parte di backend, frontend e migrazioni | richieste, scelte di comportamento, divisione del lavoro |
| Interfaccia | pagine scritte leggendo il design dal file Figma | scelta di seguire il design e di cosa lasciare fuori |
| Test | gran parte dei test unitari e del percorso E2E | scelta del percorso da coprire |
| CI, Docker e deploy | configurazione, script e guide | scelta di dove e come pubblicare |
| Documentazione | stesura di README, ADR, file dei requisiti e documento di progetto | decisioni riportate nei documenti |

- _Altri strumenti usati (es. Copilot, generatori di immagini): **[DA COMPLETARE, oppure scrivere "nessuno"]**_

**Come si riconosce.** I commit fatti con l'IA hanno la riga `Co-Authored-By: Claude`: al 16/12/2026 sono tutti, esclusi i merge. Anche le descrizioni delle pull request dichiarano l'uso dell'IA.

**Come controlliamo il risultato.** Ogni modifica passa da lint, controllo dei tipi, test unitari ed E2E nella CI. Le regole che l'IA deve seguire sono scritte in [`CLAUDE.md`](CLAUDE.md).

Le scelte di progetto e la responsabilità del risultato sono nostre.

## Licenza

Distribuito con licenza **GNU Affero General Public License v3.0** (AGPL-3.0-only): chi offre una versione modificata come servizio online deve renderne disponibile il codice sorgente. Il testo completo è nel file [`LICENSE`](LICENSE).
