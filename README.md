<div align="center">

<img src="docs/immagini/copertina.jpg" alt="Nido: hai un'idea? Trova il team. A destra la home su desktop e la ricerca dei ruoli aperti su telefono" width="100%">

# Nido

**La piattaforma dell'Incubatore ITS: studenti e docenti si trovano per competenze e formano team attorno a progetti e start-up.**

[![CI](https://github.com/4L3SS104/incubatore/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/4L3SS104/incubatore/actions/workflows/ci.yml)
[![Licenza AGPL-3.0](https://img.shields.io/badge/licenza-AGPL--3.0-ff5a36)](LICENSE)

[**Demo online**](https://ubox.tail300866.ts.net) · [**API**](https://ubox.tail300866.ts.net/api/docs) · [**Documento di progetto**](docs/documento-di-progetto.md) · [**Avvio rapido**](#avvio-rapido-docker)

Project Work di Laboratorio 5, ITS INCOM · Testi & Russo · dicembre 2026

</div>

---

## Perché Nido

In un ITS ci sono persone con competenze diverse, dal design allo sviluppo al marketing, divise per corso. Chi ha un'idea spesso non sa chi potrebbe aiutarlo. Chi vuole mettersi alla prova non sa quali progetti cercano persone.

Nido li fa incontrare, in uno spazio chiuso e riservato alla scuola:

1. **Ti registri** con l'email della scuola e la segreteria approva l'account.
2. **Racconti cosa sai fare**: competenze con livello e prove, e quanto tempo hai.
3. **Pubblichi un progetto** e dici quali ruoli cerchi, oppure ti candidi a un ruolo aperto.
4. **Il team si forma**: il proprietario accetta la candidatura, o ti invita dal tuo profilo.

## Uno sguardo

| Home | Ruoli aperti | Profilo |
|:-:|:-:|:-:|
| <img src="docs/immagini/mobile-home.jpg" alt="Home su telefono: la propria disponibilità e un progetto con i ruoli aperti" width="250"> | <img src="docs/immagini/mobile-ruoli.jpg" alt="Esplora su telefono: elenco dei ruoli aperti con competenze richieste e posti liberi" width="250"> | <img src="docs/immagini/mobile-profilo.jpg" alt="Profilo su telefono: bio, disponibilità e competenze con livello" width="250"> |

**Dettaglio di un progetto**: posti occupati, competenze richieste, team. «Adatto a te» compare quando hai le competenze del ruolo.

<img src="docs/immagini/progetto.jpg" alt="Dettaglio del progetto Sito fiera ITS: ruolo Programmatore Vue segnato come adatto a te, candidatura in attesa e team di tre persone" width="100%">

<details>
<summary><b>Altre schermate</b>: chat e area admin</summary>

<br>

<img src="docs/immagini/chat.jpg" alt="Chat diretta tra due studenti" width="100%">

<img src="docs/immagini/admin.jpg" alt="Area admin, gestione utenti: ruolo, stato e azioni per ogni account" width="100%">

</details>

Persone e progetti nelle schermate sono dati demo inventati.

## Cosa si può fare

Lo stato di ogni requisito della consegna, con i limiti noti, è nell'[**elenco dei requisiti**](docs/elenco-requisiti.md). Ogni requisito funzionale ha il suo file in [`docs/rf/`](docs/rf/README.md).

| Area | Funzioni | Requisiti |
|---|---|---|
| **Account** | registrazione con i domini della scuola, informativa sulla privacy, verifica dell'email, approvazione, recupero password | RF-01, 02, 04 |
| **Profilo** | percorso e anno, link esterni, competenze con livello e prove, disponibilità con tipo di contributo, ore e scadenza | RF-06, 07 |
| **Progetti** | creazione, stati (idea, in corso, concluso, abbandonato), ruoli con più posti, team, passaggio di proprietà, storico | RF-08, 09, 12 |
| **Candidature e inviti** | messaggio, risposta, ritiro, scadenza dopo 14 giorni | RF-10, 11 |
| **Ricerca** | persone, progetti e ruoli, con filtri e «Adatto a te» | RF-13, 14 |
| **Notifiche** | campanella con contatore e Casella | RF-15 |
| **Amministrazione** | utenti (anche creazione, eliminazione e link per la password), domini, cataloghi, segnalazioni, moderazione, log delle azioni | RF-02, 03, 05, 16 |
| **Extra** | [chat diretta](docs/rf/EXTRA-chat-diretta.md) in tempo reale, versione base di solo testo | — |

**Chi la usa.** Studente e Docente hanno gli stessi permessi; il docente ha un'etichetta accanto al nome. L'Amministratore (segreteria) gestisce la piattaforma e non partecipa ai progetti. La matrice completa è in [`modello-dati-e-permessi.md`](docs/modello-dati-e-permessi.md), §5.

**Cosa manca.** Allegati e modifica dei messaggi in chat, Reel, notifiche in tempo reale (si aggiornano ogni 45 secondi). L'elenco completo è nel [documento di progetto](docs/documento-di-progetto.md#11-limiti-e-prossimi-passi), §11.

## Demo online

**https://ubox.tail300866.ts.net**

Le credenziali sono consegnate a parte: il repository è pubblico e **le password qui sotto valgono solo in locale**. La demo gira su un mini PC a casa nostra: se non risponde, Nido si prova in locale con i due comandi qui sotto.

## Avvio rapido (Docker)

Serve solo Docker con Docker Compose.

```bash
cp .env.example .env          # valori pronti per una prova in locale
docker compose up --build
```

| Cosa | Indirizzo |
|---|---|
| App | http://localhost:8080 |
| Documentazione API (OpenAPI / Swagger) | http://localhost:8080/api/docs |
| Email di prova (Mailpit) | http://localhost:8025 |

All'avvio il backend applica le migrazioni e lancia il seed (idempotente: si può riavviare senza duplicare dati). Se Nido deve essere raggiungibile da altri, cambiate prima in `.env` le password e i due segreti JWT (`JWT_ACCESS_SECRET` e `JWT_REFRESH_SECRET`): sono le chiavi con cui il server protegge le sessioni di login. Con i valori di esempio, che sono pubblici, qualcuno potrebbe entrare come un altro utente. Si generano con `openssl rand -base64 48`, una diversa per ciascuno. Da un altro dispositivo serve anche HTTPS: su `http://` la sessione non si rinnova, perché il cookie è `secure`.

### Account demo (solo in locale)

| Ruolo | Email | Password |
|---|---|---|
| Amministratore | `admin@itsincom.it` | `Admin123!` |
| Docente | `docente@itsincom.it` | `Demo123!` |
| Studente | `studente@studenti.itsincom.it` | `Demo123!` |
| Studente | `studente2@studenti.itsincom.it` | `Demo123!` |

Con `SEED_DEMO=true` ci sono anche altre persone con la stessa password demo, progetti con foto, team, prove, candidature e inviti in attesa. L'elenco è in [`seed-demo.ts`](apps/backend/prisma/seed-demo.ts). Le password si scelgono in `.env` (`SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD`) **prima del primo avvio**: il seed non tocca gli account già creati, dopo si cambiano dal profilo. Con `SEED_DEMO=false` il seed crea solo admin, domini ammessi e cataloghi.

<details>
<summary><b>Email vere con Gmail</b> (facoltativo)</summary>

<br>

**La demo online invia email vere** da un account Gmail creato per il progetto. In locale, invece, le email non partono: le raccoglie Mailpit, una casella finta che si apre su http://localhost:8025, così chiunque può provare Nido senza configurare nulla.

Per inviare email vere anche dalla propria copia serve un account Gmail con la verifica in due passaggi e una [password per le app](https://myaccount.google.com/apppasswords). In `.env`:

```bash
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=indirizzo@gmail.com
SMTP_PASSWORD=passwordperleapp              # 16 caratteri, senza spazi
MAIL_FROM="Nido <indirizzo@gmail.com>"      # stesso indirizzo di SMTP_USER
```

Poi `docker compose up -d backend`. I link nelle email usano `APP_URL`: con `localhost` si aprono solo dal PC su cui gira Nido.

</details>

<details>
<summary><b>Mettere Nido online</b></summary>

<br>

[`docs/deploy.md`](docs/deploy.md) spiega come pubblicarlo da un mini PC di casa (Arch Linux) con HTTPS, senza aprire porte sul router. Si aggiorna a mano con `scripts/deploy.sh`.

Se davanti a nginx c'è un altro proxy (es. Tailscale Funnel), in `.env` mettete `TRUST_PROXY_HOPS=2`, oltre a `APP_URL` e `CORS_ORIGIN` con l'indirizzo pubblico. Il limite ai tentativi di login conta per IP + email: con il numero sbagliato tutti avrebbero lo stesso IP (troppo basso) o chiunque potrebbe fingerne uno diverso (troppo alto).

</details>

## Com'è fatto

```mermaid
flowchart LR
    B[Browser<br/>Vue 3 + PrimeVue] -->|HTTPS| N[nginx<br/>file statici e proxy]
    N -->|"/api e WebSocket"| S[Backend NestJS]
    S -->|Prisma| D[(PostgreSQL 16)]
    S --> V[(Volume uploads<br/>immagini)]
    S -->|SMTP| M[Mailpit o Gmail]
```

| Area | Scelta |
|---|---|
| Repository | monorepo pnpm (frontend + backend + e2e) |
| Frontend | Vue 3, Vite, TypeScript, PrimeVue, Pinia, vue-i18n (testi in italiano separati dal codice) |
| Backend | NestJS, OpenAPI con `@nestjs/swagger`; WebSocket (Socket.IO) per la chat |
| Database | PostgreSQL 16 con Prisma; ID UUID, date `timestamptz` esposte in UTC ISO 8601 |
| Autenticazione | JWT: access token 15 min in memoria, refresh token 7 giorni in cookie httpOnly, ruotato e salvato come hash; password con argon2 |
| File e immagini | volume Docker `uploads`; nel DB solo il percorso relativo |
| Test | 748 test con Vitest (554 backend, 194 frontend) ed E2E con Playwright, su desktop e mobile |
| CI | GitHub Actions: lint, build, test ed E2E a ogni push |

Il perché di ogni scelta, con le alternative scartate, è negli ADR in [`docs/adr`](docs/adr/README.md).

```
apps/
  backend/        NestJS + Prisma (API REST su /api)
    prisma/       schema, migrazioni, seed
  frontend/       Vue 3 + Vite + PrimeVue
e2e/              Playwright: percorso principale e chat
docs/             requisiti, ADR, modello dati, wireframe, guide
scripts/          deploy
```

L'E2E principale segue tutto il percorso: registrazione → approvazione → progetto → candidatura → accettazione.

## Sviluppo in locale

Requisiti: Node 22 (`.nvmrc`), pnpm 10 (`corepack enable`), Docker per database ed email.

**1. Aprire le porte del database e di Mailpit.** `docker-compose.yml` non le espone. Create `docker-compose.override.yml` (è ignorato da git):

```yaml
services:
  db:
    ports: ['127.0.0.1:5432:5432']
  mailpit:
    ports: ['127.0.0.1:1025:1025']
```

Se la 5432 è già occupata, usate per esempio `127.0.0.1:5433:5432` e cambiate la porta anche in `DATABASE_URL`.

**2. Configurare e avviare.**

```bash
pnpm install
cp .env.example .env
sed -e 's/@db:5432/@localhost:5432/' -e 's/localhost:8080/localhost:5173/' \
    -e 's/^SMTP_HOST=.*/SMTP_HOST=localhost/' -e 's#^UPLOAD_DIR=.*#UPLOAD_DIR=./uploads#' \
    .env > apps/backend/.env
docker compose up -d db mailpit              # database ed email di prova
pnpm db:migrate                              # migrazioni
pnpm db:seed                                 # admin + dati demo
pnpm dev                                     # backend :3000 + frontend :5173 (proxy /api)
```

Il comando `sed` prepara la configurazione per lavorare fuori da Docker: indirizzi su `localhost`, frontend sulla porta 5173 e upload in una cartella locale.

| Comando | Cosa fa |
|---|---|
| `pnpm lint` | ESLint su tutto il monorepo |
| `pnpm typecheck` | controllo dei tipi di backend e frontend |
| `pnpm test` | test unitari (Vitest) |
| `pnpm build` | build di frontend e backend, con il controllo dei tipi |
| `pnpm e2e` | test end-to-end Playwright, con l'app avviata su :8080; la prima volta `pnpm --filter e2e install-browsers` |

## Documentazione

| Documento | Contenuto |
|---|---|
| [`docs/documento-di-progetto.md`](docs/documento-di-progetto.md) | il progetto in breve: obiettivo, requisiti, architettura, organizzazione, rischi |
| [`docs/elenco-requisiti.md`](docs/elenco-requisiti.md) | stato di ogni requisito della consegna e limiti noti |
| [`docs/consegna/`](docs/consegna) | documento di progetto (DOCX), sicurezza (PDF), presentazione (PPTX) |
| [`docs/sicurezza.md`](docs/sicurezza.md) | misure adottate, attacchi provati prima e dopo, limiti |
| [`docs/api/`](docs/api/README.md) | copia della documentazione OpenAPI e indice delle rotte |
| [`docs/wbs-gantt.xlsx`](docs/wbs-gantt.xlsx) | WBS e Gantt con responsabile, dipendenze, date previste e reali, ruoli, rischi |
| [`docs/piano-di-lavoro.md`](docs/piano-di-lavoro.md) | i passi del Gantt fino alla consegna |
| [`docs/rf/`](docs/rf/README.md) | un file per requisito con passi, test e "fatto quando" |
| [`docs/mappa-pagine.md`](docs/mappa-pagine.md) | pagine, rotte e componenti |
| [`docs/modello-dati-e-permessi.md`](docs/modello-dati-e-permessi.md) | ER, stati, permessi, notifiche |
| [`docs/idee-progetto.md`](docs/idee-progetto.md) | idee approvate e decisioni |
| [`docs/deploy.md`](docs/deploy.md) | pubblicazione online, aggiornamenti e backup |
| [`docs/mini-pc.md`](docs/mini-pc.md) | installazione e aggiornamenti sul mini PC, da dare a Claude |
| [`docs/wireframe/`](docs/wireframe/README.md) | wireframe esportati da Figma |
| [`docs/diario/parte-a.md`](docs/diario/parte-a.md) | diario di lavoro di Testi: passi, scelte e imprevisti |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) · [`CLAUDE.md`](CLAUDE.md) | come lavoriamo in due, regole per Claude |

## Uso dell'intelligenza artificiale

> Dichiarazione richiesta dal regolamento del Project Work. Aggiornata al 18/12/2026.

Abbiamo usato l'IA generativa in modo esteso, in tutte le fasi del progetto. Lo strumento principale è **Claude** di Anthropic, soprattutto con **Claude Code**, che lavora direttamente nel repository.

| Fase | Cosa ha fatto l'IA | Cosa abbiamo fatto noi |
|---|---|---|
| Idee e requisiti | discussione delle idee, stesura dei documenti | scelta delle idee, delle regole e delle priorità |
| Modello dati e permessi | bozza dello schema e della matrice dei permessi | decisioni sui punti aperti |
| Codice (RF-01…RF-16) | gran parte di backend, frontend e migrazioni | richieste, scelte di comportamento, divisione del lavoro |
| Interfaccia | pagine scritte leggendo il design dal file Figma | scelta di seguire il design e di cosa lasciare fuori |
| Test | gran parte dei test unitari e del percorso E2E | scelta del percorso da coprire |
| CI, Docker e deploy | configurazione, script e guide | scelta di dove e come pubblicare |
| Documentazione | stesura di README (copertina compresa), ADR, file dei requisiti e documento di progetto | decisioni riportate nei documenti |

**Immagini.** Le 5 foto dei dati demo (in [`seed-assets/`](apps/backend/prisma/seed-assets)), che si vedono anche nelle schermate di questo README, sono generate con l'IA di Google: lo riportano i metadati dei file. Arrivano dal nostro file Figma.

**Come si riconosce.** I commit fatti con l'IA hanno la riga `Co-Authored-By: Claude`: al 18/12/2026 sono tutti, esclusi i merge. Anche quasi tutte le descrizioni delle pull request dichiarano l'uso dell'IA.

**Come controlliamo il risultato.** Ogni modifica passa da lint, controllo dei tipi, test unitari ed E2E nella CI. Le regole che l'IA deve seguire sono scritte in [`CLAUDE.md`](CLAUDE.md).

Le scelte di progetto e la responsabilità del risultato sono nostre.

## Licenza

Distribuito con licenza **GNU Affero General Public License v3.0** (AGPL-3.0-only): chi offre una versione modificata come servizio online deve renderne disponibile il codice sorgente. Il testo completo è nel file [`LICENSE`](LICENSE).
