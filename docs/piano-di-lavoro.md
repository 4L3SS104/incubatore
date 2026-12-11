# Piano di lavoro: i 16 passi da fare (dal Gantt)

Fonte: WBS e Gantt su FigJam (https://www.figma.com/board/Q2HbHly9Gd28x8Wu4U1eWF). Consegna **venerdì 18/12**, sviluppo dal **lunedì 14/12**. Sabato 12 e domenica 13 di riserva.
Già fatto: 1.1 idee e requisiti · 1.2 mappa pagine e modello dati · 1.3 wireframe · 2.1 repo e struttura. In corso l'11/12: 1.4 chiusura Figma e ADR.

| # | WBS | Passo | Cosa produce | RF / file |
|---|---|---|---|---|
| 1 | 2.2 | Unire la PR di setup; Prisma: migrazioni, admin, dati demo | `docker compose up` parte con admin e utenti demo; schema allineato al modello v4 (`profileHiddenAt`, notifiche scadute/annullate) | tutti |
| 2 | 2.3 | CI: build, lint, test | GitHub Actions verde su `main` **e `develop`** | — |
| 3 | 3.1 | Auth JWT e account | login, refresh, logout, registrazione, verifica email, reset password, guard dei ruoli | RF-01, RF-04 |
| 4 | 3.2 | Admin: approvazioni, utenti, cataloghi | API admin + log admin | RF-02, RF-03, RF-05 |
| 5 | 3.3 | Profilo, competenze, disponibilità | API profilo, prove, onboarding | RF-06, RF-07 |
| 6 | 3.4 | Progetti, ruoli, candidature, inviti, membri | API progetti con policy `ProjectAccess` | RF-08…RF-12 |
| 7 | 3.5 | Ricerca, notifiche, segnalazioni | API search, notifications, reports | RF-13…RF-16 |
| 8 | 3.6 | Chat diretta con allegati (WebSocket) | conversazioni, messaggi, allegati | extra |
| 9 | 4.1 | Layout, navigazione, i18n, pagine di accesso | `AppLayout`, barra in alto/in basso, pagine A1–A5 | RF-01, RF-04 |
| 10 | 4.2 | Feed, dettaglio progetto, profilo, onboarding | pagine U1–U4, U6, U7 | RF-06…RF-09, RF-12 |
| 11 | 4.3 | Ricerca, inviti e candidature, notifiche | Esplora, Casella, M1, modali | RF-10, RF-11, RF-13…RF-15 |
| 12 | 4.4 | Area admin e chat | AD1–AD7, U10–U11 | RF-02, RF-03, RF-05, RF-16 |
| 13 | 5.1 | Test unitari e 1 test E2E (Playwright) | `e2e/tests/percorso-principale.spec.ts` senza `test.fixme` | — |
| 14 | 5.2 | Correzioni, responsive, accessibilità | controlli su mobile e da tastiera | — |
| 15 | 6.1 | Demo online con credenziali per ruolo | server (prova del deploy già il 16/12) | — |
| 16 | 6.2 | README, OpenAPI, ER, documento di progetto, WBS/Gantt | consegna | — |

Dopo: 6.3 **consegna 18/12**; prove della presentazione per l'esposizione del 26–27 gennaio.

## Rischi da tenere d'occhio (dalla board)
- Poco tempo (3–4 giorni effettivi): **prima tutti gli RF obbligatori**, Reel ed extra solo se avanza tempo.
- Chat più lunga del previsto: ripiego su aggiornamento ogni 10 s.
- Frontend e backend non combaciano: **contratto OpenAPI** scritto subito e tenuto aggiornato.
- Documentazione all'ultimo: README e ADR scritti man mano.
- Uno dei due assente: codice su GitHub **ogni giorno**.
