# Nido · Documento di progetto

Project Work di Laboratorio 5, ITS INCOM · Testi & Russo · consegna 18 dicembre 2026 · licenza AGPL-3.0

| Cosa | Dove |
|---|---|
| Demo online | https://ubox.tail300866.ts.net · può non essere sempre raggiungibile, vedi [§9](#9-messa-online) |
| Credenziali per ruolo | un account per ruolo (Admin, Docente, Studente), **consegnate a parte** con la consegna: il repository è pubblico, quindi non sono scritte qui e non sono quelle demo del README |
| Codice | https://github.com/4L3SS104/incubatore |
| Documentazione API (OpenAPI) | `/api/docs` sull'indirizzo della demo · copia in [`docs/api`](api/README.md) |
| Sicurezza e prove di attacco | [`sicurezza.md`](sicurezza.md) |
| File da consegnare | [`docs/consegna`](consegna): documento di progetto (DOCX), sicurezza (PDF), presentazione (PPTX) |
| Wireframe | [Figma](https://www.figma.com/design/kXmNIVrtKRPbGkx1sh6vTu) · [`docs/wireframe/`](wireframe/README.md) |
| WBS, Gantt, ruoli e rischi | [FigJam](https://www.figma.com/board/Q2HbHly9Gd28x8Wu4U1eWF) (piano) · [`wbs-gantt.xlsx`](wbs-gantt.xlsx) (WBS e Gantt con responsabile, dipendenze, priorità, date previste e reali, ruoli, rischi con esito) |

---

## 1. Il problema e l'obiettivo

In un ITS ci sono persone con competenze diverse, dal design allo sviluppo al marketing, divise per corso. Chi ha un'idea spesso non sa chi potrebbe aiutarlo, e chi vuole mettersi alla prova non sa quali progetti cercano persone.

**Nido** è la piattaforma dell'Incubatore ITS: studenti e docenti si trovano per competenze e formano team attorno a progetti e start-up. È uno spazio chiuso: senza login si vedono solo le pagine di accesso e registrazione.

Il percorso principale:

1. uno studente si registra con l'email della scuola e la verifica;
2. la segreteria approva l'account;
3. qualcuno pubblica un progetto e dice quali ruoli cerca;
4. lo studente si candida a un ruolo, oppure riceve un invito;
5. il proprietario accetta e lo studente entra nel team.

È anche il percorso coperto dal test end-to-end.

## 2. Chi usa Nido

| Ruolo | Cosa fa |
|---|---|
| **Studente** | cura il profilo, pubblica progetti, si candida, invita, fa parte dei team |
| **Docente** | le stesse cose dello Studente, con il tag "Docente" accanto al nome |
| **Amministratore** (segreteria) | approva gli account, gestisce utenti, domini email e cataloghi, modera i contenuti. Non partecipa ai progetti |

**Proprietario** e **membro** non sono ruoli dell'account: valgono per un singolo progetto. La matrice completa dei permessi è in [`modello-dati-e-permessi.md`](modello-dati-e-permessi.md), §5.

## 3. Requisiti

Lo stato di ogni requisito della consegna, con i limiti noti, è in [`elenco-requisiti.md`](elenco-requisiti.md). Ogni file in [`docs/rf/`](rf/README.md) contiene la richiesta, le scelte fatte e la lista "Fatto quando".

| RF | Requisito | In breve | PR |
|---|---|---|---|
| [01](rf/RF-01-registrazione.md) | Registrazione | solo domini email ammessi, verifica dell'email con un link | #4 |
| [02](rf/RF-02-approvazione-account.md) | Approvazione account | notifica all'admin, che approva o rifiuta dopo la verifica dell'email | #7 |
| [03](rf/RF-03-gestione-utenti.md) | Gestione utenti | creazione, ruoli, sospensione ed eliminazione con motivo, domini, log delle azioni | #11 |
| [04](rf/RF-04-login-logout-password.md) | Login, logout, password | sessione rinnovata da sola, reset con un link dell'admin o via email | #5 |
| [05](rf/RF-05-percorsi-e-catalogo-competenze.md) | Percorsi e competenze | catalogo gestito dall'admin, proposte degli utenti | #6 |
| [06](rf/RF-06-profilo.md) | Profilo | percorso e anno, link esterni, competenze con livello e prove, onboarding in 3 passi | #9 |
| [07](rf/RF-07-disponibilita.md) | Disponibilità | semaforo con testo, tipo di contributo, ore a settimana e scadenza | #9 |
| [08](rf/RF-08-creazione-progetto.md) | Creazione progetto | feed, dettaglio, stati idea, in corso, concluso, abbandonato | #8 |
| [09](rf/RF-09-ruoli-ricercati.md) | Ruoli ricercati | ruoli con più posti e competenze richieste | #8 |
| [10](rf/RF-10-candidature.md) | Candidature | messaggio, risposta, ritiro, scadenza dopo 14 giorni | #10 |
| [11](rf/RF-11-inviti.md) | Inviti | dal profilo di una persona, stesse regole delle candidature | #10 |
| [12](rf/RF-12-gestione-membri.md) | Gestione membri | rimozione, uscita, passaggio di proprietà con motivo e storico | #19 |
| [13](rf/RF-13-ricerca-persone.md) | Ricerca persone | per competenza, livello, disponibilità, percorso | #13 |
| [14](rf/RF-14-ricerca-progetti-e-ruoli.md) | Ricerca progetti e ruoli | filtri e "Adatto a te" in base alle proprie competenze | #16 |
| [15](rf/RF-15-notifiche.md) | Notifiche | campanella con contatore e Casella | #12 |
| [16](rf/RF-16-segnalazioni-e-moderazione.md) | Segnalazioni e moderazione | coda per l'admin, contenuti nascosti e ripristinati | #21, #26 |

**Extra.** La [chat diretta](rf/EXTRA-chat-diretta.md) e il Reel non fanno parte dei 16 requisiti. Chiusi i requisiti, il 16/12 abbiamo fatto la **chat in versione base**: messaggi di testo tra due persone, in tempo reale con il WebSocket, aperta dal bottone «Messaggio» sul profilo, con il contatore delle chat non lette nella barra. Restano fuori allegati, modifica ed eliminazione dei messaggi, silenzia/archivia e la scheda «Riguardo a». Il Reel non è stato fatto.

## 4. Architettura

```mermaid
flowchart LR
    B[Browser<br/>Vue 3 + PrimeVue] -->|HTTPS| N[nginx<br/>file statici e proxy]
    N -->|/api| S[Backend NestJS]
    S -->|Prisma| D[(PostgreSQL 16)]
    S --> V[(Volume uploads<br/>immagini)]
    S -->|SMTP| M[Mailpit o Gmail]
```

Tutto parte con un solo `docker compose up --build`. All'avvio il backend applica le migrazioni e crea l'admin iniziale, i cataloghi e, se richiesto, i dati demo.

Ogni scelta importante ha un ADR con il contesto e le alternative scartate:

| ADR | Scelta | Perché, in una riga |
|---|---|---|
| [001](adr/001-monorepo.md) | Monorepo pnpm | una PR contiene la funzione intera: API, pagina e test |
| [002](adr/002-frontend-vue-primevue.md) | Vue 3, Vite, PrimeVue 4 | componenti già accessibili, licenza MIT compatibile con un progetto AGPL |
| [003](adr/003-backend-nestjs.md) | NestJS | guard per i permessi e documentazione OpenAPI generata dal codice |
| [004](adr/004-database-postgres-prisma.md) | PostgreSQL con Prisma | dati relazionali, migrazioni versionate, client tipizzato |
| [005](adr/005-autenticazione-jwt.md) | JWT con refresh token ruotato | nessun token in `localStorage`, sospensione con effetto immediato |
| [006](adr/006-file-volume-docker.md) | File su volume Docker | nessun servizio in più da gestire |
| [007](adr/007-design-e-interfaccia.md) | Design: mobile prima, modalità notte | un solo posto per colori e testi, controllato da un test |

Il backend ha un modulo per area (`auth`, `admin`, `catalog`, `profile`, `projects`, `requests`, `search`, `notifications`, `reports`…), con controller sottili e logica nei service. Il frontend separa pagine, componenti riusabili, chiamate API e stato (Pinia).

## 5. Dati

Lo schema ha 24 tabelle. Diagramma ER, stati e regole sono in [`modello-dati-e-permessi.md`](modello-dati-e-permessi.md); lo schema definitivo è [`schema.prisma`](../apps/backend/prisma/schema.prisma).

Le regole che valgono ovunque:

- **ID UUID**, mai sequenziali; date in `timestamptz`, esposte in UTC ISO 8601.
- **Quasi niente si cancella davvero**: cataloghi disattivati, contenuti moderati nascosti, progetti eliminati e membri usciti conservati con la data.
- **Ogni azione delicata lascia traccia**: lo storico del progetto per il team, il log admin per la segreteria, con il motivo quando è obbligatorio.
- **I testi delle notifiche non stanno nel database**: si salvano tipo e dati, il testo lo compone il frontend.

## 6. Sicurezza e permessi

Le misure complete, gli attacchi provati e i limiti sono in [`sicurezza.md`](sicurezza.md). In breve:

- **Permessi controllati nel backend.** Tutte le rotte chiedono il login, salvo quelle aperte in modo esplicito. Le azioni sul progetto passano da una policy unica (`ProjectAccess`). Le protezioni nel frontend servono solo all'esperienza d'uso.
- **Sessione.** Access token di 15 minuti, tenuto solo in memoria. Refresh token di 7 giorni in un cookie `httpOnly`, cambiato a ogni uso. Se qualcuno riusa un token vecchio, si chiudono tutte le sessioni dell'utente.
- **Password** salvate con argon2. Al massimo 5 tentativi di login al minuto per IP ed email.
- **File.** Il tipo si controlla dal contenuto, non dal nome. I file si salvano con un nome UUID. Avatar, copertine e prove si aprono solo con un URL firmato, creato per chi ha fatto l'accesso, che scade dopo 1–2 giorni.
- **Header.** nginx manda Content-Security-Policy, `nosniff`, divieto di iframe, Referrer-Policy e HSTS.
- **Dati personali.** L'informativa si accetta alla registrazione. Eliminare un account cancella i dati della persona.
- **Azioni contemporanee.** Ingressi, uscite e passaggi di proprietà avvengono in transazione. All'ingresso il ruolo viene bloccato, così due accettazioni insieme non occupano lo stesso posto.
- **Amministratori.** Un admin non può sospendere o declassare sé stesso, e deve restare sempre almeno un admin attivo.

## 7. Interfaccia

- **Mobile prima**: barra in basso sul telefono, barra in alto sul desktop. La [mappa delle pagine](mappa-pagine.md) descrive ogni schermata.
- **Accessibilità**: etichetta su ogni campo, uso da tastiera, annunci `aria-live` per le notifiche nuove. Il colore non è mai l'unica informazione: il semaforo della disponibilità ha sempre anche il testo.
- **Modalità notte**, come la pagina "Modalità notte" del Figma. Colori, grandezze dei testi (7 in tutto) e icone vengono solo dalle variabili del tema in `style.css`: un test (`design-system.spec.ts`) fa fallire la CI se un componente usa un colore o una grandezza scritti a mano.
- **Testi in italiano separati dal codice**, tutti in `it.json`.

## 8. Test e qualità

| Livello | Strumento | Situazione al 18/12/2026 |
|---|---|---|
| Unità e rotte | Vitest | 748 test: 554 backend, 194 frontend, tutti superati |
| End-to-end | Playwright | percorso principale completo e chat base tra due browser in tempo reale, su desktop e mobile |
| Analisi del codice | ESLint, TypeScript | nessun avviso ammesso |

La CI su GitHub Actions esegue lint, build, test ed E2E a ogni push e su ogni pull request. L'E2E gira sullo stack Docker completo.

## 9. Messa online

La demo è su **https://ubox.tail300866.ts.net**. Gira con Docker Compose su un mini PC e Tailscale Funnel la pubblica in HTTPS senza aprire porte sul router.

> **La demo può non essere sempre raggiungibile.** Ospitarla su un computer a casa è stata una nostra iniziativa. Dipende quindi solo da quel mini PC, collegato alla corrente e al Wi-Fi: se va via la luce o cade la connessione, anche per un attimo, il sito non risponde finché non tornano. In quel caso Nido si può provare in locale con `docker compose up --build`, come spiegato nel [README](../README.md).

Si aggiorna a mano dopo ogni merge su `main` con la CI verde: `scripts/deploy.sh` fa backup del database, build, avvio e controllo dello stato. Fino al 16/12/2026 il deploy partiva da solo, con un runner di GitHub Actions sul mini PC: lo abbiamo tolto prima di rendere pubblico il repository, perché chiunque avrebbe potuto aprire una PR che esegue comandi su quel PC. Dettagli, backup e ripristino in [`deploy.md`](deploy.md).

## 10. Organizzazione del lavoro

### Chi ha fatto cosa

| Persona | Parti principali |
|---|---|
| **Testi** | login e sessione (RF-04, con Russo), membri (RF-12), ricerca (RF-13, RF-14), segnalazioni (RF-16), tema e modalità notte (anche area admin), Home e Dettaglio progetto come in Figma, dati demo |
| **Russo** | registrazione (RF-01), area admin (RF-02, RF-03), cataloghi (RF-05), profilo e disponibilità (RF-06, RF-07), progetti e ruoli (RF-08, RF-09), candidature e inviti (RF-10, RF-11), notifiche (RF-15), moderazione diretta (RF-16), email, deploy |

Idee, requisiti, modello dati e wireframe: insieme. La divisione iniziale era per colonne ([`docs/rf/README.md`](rf/README.md)); l'abbiamo cambiata durante il lavoro, in base a chi era libero.

### Fasi

| WBS | Fase | Fatto |
|---|---|---|
| 1 | Idee, requisiti, modello dati, mappa pagine, wireframe | entro l'11/12 |
| 2 | Repository, Docker Compose, CI, seed | 11/12 |
| 3–4 | Backend e frontend dei 16 requisiti | 11/12 – 15/12 |
| 5 | Test E2E, correzioni, pagine come in Figma, modalità notte, parti mancanti rispetto alla consegna | 14/12 – 18/12 |
| 6.1 | Demo online e script di deploy | 15/12 |
| 6.2 | Documentazione | 16/12 – 18/12 |
| 6.3 | Consegna | 18/12 |

Il piano con i 16 passi è in [`piano-di-lavoro.md`](piano-di-lavoro.md). Il confronto attività per attività tra piano (board FigJam) e date reali (merge delle PR) è in [`wbs-gantt.xlsx`](wbs-gantt.xlsx): quasi tutte le attività sono finite prima del previsto, perché backend e frontend di un requisito stavano nella stessa PR. La chat (3.6), extra, è stata fatta il 16/12 in versione base, solo testo.

### Metodo

Un ramo per requisito, pull request verso `develop`, `main` solo per le versioni stabili. Ogni PR si unisce con la CI verde. La revisione incrociata su GitHub era prevista, ma con i tempi stretti quasi tutte le PR sono state unite senza una revisione formale registrata. Scelte e imprevisti di una parte del lavoro sono nel [diario](diario/parte-a.md).

### Rischi

| Rischio | Come lo abbiamo gestito | Esito |
|---|---|---|
| Poco tempo, 3–4 giorni effettivi | prima i 16 requisiti, extra solo dopo | requisiti chiusi il 15/12, chat base il 16/12, Reel rimandato |
| Chat più lunga del previsto | tenuta fuori dai requisiti obbligatori, poi ridotta al solo testo | chat base fatta, nessun requisito bloccato |
| Frontend e backend che non combaciano | funzione intera in una sola PR, contratto OpenAPI | coperto anche dall'E2E |
| Documentazione all'ultimo | un file per requisito e un ADR per scelta, aggiornati durante il lavoro | a fine progetto restava da scrivere questo documento |
| Assenza di uno dei due | codice su GitHub, requisiti scritti | i requisiti sono passati da una persona all'altra senza blocchi |
| Schede dei requisiti diverse dalla consegna ufficiale (emerso il 18/12) | confronto riga per riga con il PDF | parti mancanti aggiunte lo stesso giorno |
| Licenza di PrimeVue 5 (emerso durante il lavoro) | passaggio a PrimeVue 4, con licenza MIT | risolto il 15/12 |

## 11. Limiti e prossimi passi

- **Chat diretta**: c'è la versione base, solo testo. Mancano allegati, modifica ed eliminazione dei messaggi, segnalazione di un messaggio dalla chat, silenzia e archivia.
- **Notifiche**: si aggiornano ogni 45 secondi, non in tempo reale.
- **Accessibilità e mobile**: prova da tastiera e su mobile di 13 pagine il 16/12; non è stata fatta una verifica con un lettore di schermo vero. Il testo bianco sui bottoni corallo ha poco contrasto (3,1:1).
- **Disponibilità della demo**: un solo mini PC a casa; senza corrente o Wi-Fi il sito non è raggiungibile.
- **Scelte minori da confermare con la scuola**: cosa può modificare l'admin nel proprio profilo.

## 12. Uso dell'intelligenza artificiale

Abbiamo usato Claude Code in modo esteso, anche per scrivere il codice. La dichiarazione completa è nel [README](../README.md#uso-dellintelligenza-artificiale).
