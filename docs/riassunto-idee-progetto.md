# Incubatore ITS: riassunto

Project Work di Laboratorio 5 (ITS INCOM), Testi & Russo, circa 2 settimane.

## In una frase

Una piattaforma web interna alla scuola dove studenti e docenti si trovano per competenze e formano team attorno a progetti e start-up. Va in produzione ed è open-source (AGPL-3.0).

## Le regole del gioco

- **App chiusa:** senza login si vedono solo accesso e registrazione.
- **Ruoli:** Studente, Docente (stessi permessi dello Studente più il tag "Docente") e Amministratore.
- **Registrazione:** solo con email dei domini ammessi, e l'account deve essere approvato dall'admin.
- **Valutazione:** i 16 requisiti (RF-01…RF-16) sono tutti obbligatori. Conta farli bene, **non aggiungere funzioni extra**.

## Stack

| Area | Scelta |
|---|---|
| Frontend | Vue 3 + Vite + TypeScript, con vue-i18n per i testi in italiano |
| Backend | NestJS (Node + TS), OpenAPI con @nestjs/swagger |
| Database | PostgreSQL con ID UUID; ORM ancora da scegliere tra Prisma e Drizzle |
| Test | Vitest, più Playwright per l'E2E |
| Auth | JWT: access token da 15 min in memoria, refresh token da 7 giorni in cookie httpOnly, ruotato e salvato come hash nel DB; password con argon2 |

**Vincoli tecnici:** un ADR per ogni scelta, CI (build, lint, test), avvio con un solo `docker compose`, UI responsive e accessibile, date in UTC ISO 8601, migrazioni, admin iniziale e dati demo, uso dell'IA dichiarato nel README.

## Le idee approvate

| # | Idea | In breve | RF |
|---|---|---|---|
| 1 | **Feed stile Instagram** | Home con i progetti a card (immagine, titolo, stato, ruoli aperti), filtri, dettaglio e candidatura. Niente like né commenti. | 08, 10, 14, 16 |
| 3 | **Onboarding e profilo** | Questionario in 3 passi al primo accesso. Competenze prese dal catalogo, con livello e 1–3 "prove" (link o immagini). Disponibilità a semaforo 🟢🟡🔴 con scadenza. | 05, 06, 07, 13 |
| 4 | **Inviti dal profilo** | Ricerca delle persone per competenza, poi "Invita nel progetto" scegliendo progetto e ruolo. Profilo diviso in 3 schede: Competenze, Progetti, Proposte. | 06, 11, 12, 13, 15 |
| 5 | **Area admin interna** | Dashboard, approvazione account, gestione utenti e domini, cataloghi, coda delle segnalazioni con log. | 02, 03, 05, 16 |
| 6 | **Ciclo del progetto** | Stati aperto → in lavorazione → concluso. Candidature speculari agli inviti, gestione dei membri con motivazione obbligatoria e log, notifiche di base. | 08, 09, 10, 12, 15 |

**Scartata:** Strapi come pannello admin (#2). Avrebbe voluto dire due login, un pannello in inglese e un servizio in più da gestire.

## Domande ancora aperte

**Tecniche**
- Diagramma ER e modello dati
- Prisma o Drizzle
- Matrice dei permessi (chi può fare cosa)
- Mappa delle pagine e wireframe
- Dove salvare le immagini (volume Docker o MinIO)
- Libreria UI accessibile (PrimeVue, Vuetify, Tailwind…)
- Struttura del repo, Docker Compose, CI e seed
- Percorso da coprire con il test E2E (proposta: registrazione → approvazione → progetto → candidatura → accettazione)

**Organizzative**
- Divisione del lavoro tra voi due
- WBS, Gantt, ruoli e rischi
- Dove pubblicare la demo
- Documento di progetto, README e licenza
- Scadenze e data dell'esposizione

## Note mie (da discutere)

- **Il tempo è poco.** Per due settimane le idee approvate sono tante: onboarding, prove con immagini, semaforo con scadenza automatica, log delle azioni, inviti con scadenza. Conviene separare il minimo che serve per ogni RF dalle rifiniture.
- **Lo storage delle immagini è un blocco.** Servono sia per le prove sia per le card del feed, quindi va deciso subito.
- **Le notifiche (RF-15) non sono ancora definite.** L'elenco degli eventi c'è, ma è segnato "da completare". Meglio chiuderlo prima di scrivere il modello dati.
- **Il modello dati sblocca tutto il resto.** Il diagramma ER e la matrice dei permessi sono le prime due cose da fare insieme.
