# Nido – Idee di progetto

Nome dell'app: **Nido** (progetto Incubatore ITS). Logo: un **uovo stilizzato**; il tasto "Nuovo progetto" nella barra è un uovo (un'idea che sta per nascere). ✅ Deciso il 10/12.

Project Work di Laboratorio 5 (ITS INCOM) · Testi & Russo · ~2 settimane

## Riepilogo del progetto

**Obiettivo:** piattaforma web full-stack interna alla scuola che fa incontrare studenti e docenti con competenze diverse attorno a progetti e start-up. Andrà in produzione e sarà open-source (AGPL-3.0).

**Punti chiave**
- Spazio chiuso: senza login solo accesso e registrazione.
- Tre ruoli: Studente, Docente/Staff, Amministratore.
- Registrazione solo con email dei domini ammessi, account approvati dall'admin.
- Profilo con competenze (da catalogo) e disponibilità.
- Progetti con ruoli ricercati, candidature, inviti, team.
- Ricerca di persone e progetti per competenze.
- Notifiche interne, segnalazioni e moderazione.
- RF-01…RF-16 tutti obbligatori: contano completezza e cura, **non le funzioni in più**.

**Requisiti funzionali (promemoria)**

| RF | Cosa |
|---|---|
| 01–04 | Registrazione, approvazione account, gestione utenti admin, login/logout/password |
| 05 | Percorsi di studio e catalogo competenze (admin) |
| 06–07 | Profilo e disponibilità |
| 08–09 | Creazione progetto e ruoli ricercati |
| 10–12 | Candidature, inviti, gestione membri |
| 13–14 | Ricerca persone e progetti/ruoli |
| 15 | Notifiche interne |
| 16 | Segnalazioni e moderazione |

**Vincoli tecnici:** ADR per frontend, backend, DB e auth · API OpenAPI · test + 1 E2E · CI (build, lint, test) · avvio con un solo `docker compose` · UI responsive e accessibile, testi in italiano separati dal codice · ID non sequenziali, date UTC ISO 8601, migrazioni, admin iniziale e dati demo · uso dell'IA dichiarato nel README.

**Tempi (aggiornati l'11/12):** consegna del lavoro entro il **18 dicembre** ✅; esposizione il **26/27 gennaio** (da verificare). In scaletta il lavoro è quasi quotidiano, ma i giorni effettivi di sviluppo sono **3–4 al massimo**: prima si chiude tutto su Figma, poi codice e presentazione.

**Repository:** [github.com/4L3SS104/Incubatore_ITS_Incom](https://github.com/4L3SS104/Incubatore_ITS_Incom). Backend **NestJS** confermato.

**Consegna:** demo online con credenziali per ruolo · repo pubblico (AGPL-3.0, README, config di esempio) · ADR, API, ER diagram · documento di progetto + Excel/Sheets (WBS, Gantt, ruoli, rischi) · esposizione finale.

---

## Autenticazione (JWT) — bozza ADR

**Scelta:** JWT con access token breve + refresh token in cookie httpOnly, salvato (hash) nel DB e ruotato a ogni uso. Password con argon2. In NestJS: `@nestjs/jwt` + `@nestjs/passport`.

| Token | Durata | Dove sta | Contenuto |
|---|---|---|---|
| Access | 15 min | memoria del frontend (store Pinia), header `Authorization: Bearer` | id utente, ruolo |
| Refresh | 7 giorni | cookie httpOnly, Secure, SameSite=Strict, path `/auth/refresh` | id casuale; hash nella tabella `refresh_tokens` |

**Flusso**
1. **Registrazione:** controllo dominio email ammesso → account `in_attesa` → email di verifica (Mailpit in demo).
2. **Approvazione admin:** `in_attesa` → `attivo` (oppure `rifiutato`).
3. **Login:** email + password (limite tentativi); solo account `attivo` → access token nella risposta + refresh token nel cookie.
4. **Richieste:** il frontend manda l'access token; una guard verifica firma, scadenza e ruolo (`@Roles('admin')`).
5. **Rinnovo:** access scaduto (401) → il frontend chiama `/auth/refresh` → il backend controlla il refresh nel DB, lo invalida e ne emette uno nuovo (rotazione). Un refresh già usato → si revocano tutti i token dell'utente (furto).
6. **Ricarica pagina:** l'access in memoria si perde → `/auth/refresh` all'avvio dell'app.
7. **Logout:** refresh revocato nel DB, cookie cancellato.
8. **Sospensione admin:** revoca di tutti i refresh dell'utente; resta fuori al massimo entro 15 min. Per l'effetto immediato la guard controlla anche lo stato dell'utente.
9. **Recupero password:** link via email con token monouso a scadenza; al cambio si revocano tutte le sessioni.

---

## Idee

### 1. Feed dei progetti stile Instagram

- **Idea:** le proposte di progetto si presentano come post in un feed a card. Chi è interessato entra nel post e vede tutte le informazioni.
- **Requisiti coperti:** RF-08 (vetrina dei progetti), RF-10 (dal dettaglio ci si candida), RF-14 (filtri sul feed), RF-16 (pulsante "Segnala").
- **Verdetto:** ✅ Approvata, come *modo di mostrare i progetti*, non come social vero.
- **Come:**
  - Home con feed dei progetti dai più recenti, paginato.
  - Filtri sopra il feed per competenze e stato.
  - Card con immagine, titolo, stato e badge dei ruoli aperti.
  - Post → dettaglio progetto → candidatura a un ruolo.
  - Pulsante "Segnala" nel dettaglio.
- **Fuori scope (per ora):** like, commenti, follower, storie.
- **Se avanza tempo:** "Mi interessa" che salva il progetto tra i preferiti.

---

### 2. Pannello admin con Strapi

- **Idea:** usare Strapi come pannello per l'amministratore.
- **Requisiti coperti:** RF-03, RF-05, RF-16.
- **Verdetto:** ❌ Scartata.
- **Note:** due login separati (admin Strapi e utenti app), pannello in inglese e poco personalizzabile, logica comunque da scrivere a mano, due servizi da gestire. Meglio un'area admin dentro l'app, riservata al ruolo Amministratore (utenti da approvare, cataloghi, segnalazioni).

---

## Stack scelto

| Area | Scelta | Note |
|---|---|---|
| Frontend | Vue 3 + Vite + TypeScript | vue-i18n per i testi in italiano separati dal codice |
| Backend | Node + TypeScript + NestJS | OpenAPI con @nestjs/swagger, guard per i ruoli |
| Database | PostgreSQL | Prisma o Drizzle per migrazioni e dati demo; ID UUID |
| Test | Vitest + Playwright | Playwright per il test E2E sul percorso principale |

Ogni scelta va motivata in un ADR in `docs/` (frontend, backend, database, autenticazione). Vincoli: ID non sequenziali, date UTC ISO 8601, migrazioni, admin iniziale e dati demo, avvio con un solo `docker compose`.

---

### 3. Onboarding, competenze dimostrate e disponibilità a semaforo

- **Idea:** al primo accesso un breve questionario guidato (area in cui ti senti più forte, percorso di studio, livello) che precompila il profilo. Nel profilo si aggiungono altre competenze, anche non scolastiche, dimostrate con progetti (link o immagini, stile Fiverr). Disponibilità stile Discord: 🟢 disponibile, 🟡 poco disponibile, 🔴 non disponibile, con una durata.
- **Requisiti coperti:** RF-05 (catalogo), RF-06 (profilo), RF-07 (disponibilità), aiuta RF-13 (ricerca persone).
- **Verdetto:** ✅ Approvata.
- **Come:**
  - Onboarding in 3 passi, saltabile ma riproponibile: percorso di studio → aree (design, frontend, backend, marketing…) → competenze del catalogo suggerite dall'area, con livello (base / intermedio / avanzato).
  - Competenze sempre scelte dal catalogo, così la ricerca funziona. Se una competenza manca, l'utente la **propone** e l'admin la approva nel catalogo.
  - Ogni competenza può avere 1–3 "prove": titolo, link (GitHub, Behance, sito…) e un'immagine facoltativa. Badge "dimostrata" sulla competenza che ne ha almeno una.
  - Disponibilità: stato a semaforo + "fino al" (1 settimana, 1 mese, data) + ore a settimana + per cosa (progetti scolastici, personali, start-up). Alla scadenza lo stato torna in automatico a "da aggiornare". Pallino colorato su avatar, card e risultati di ricerca; filtro per disponibilità nella ricerca.
- **Fuori scope:** verifica delle prove da parte dei docenti, endorsement tra utenti.
- **Note:** le immagini richiedono uno storage (volume Docker o MinIO): valido per anche le immagini dei progetti del feed.

---

### 4. Inviti dal profilo e profilo a 3 schede

- **Idea:** chi cerca un ruolo filtra le persone per competenza, vede le prove (immagini, link), apre il profilo più adatto e preme "Invita nel progetto". L'invito arriva nella casella della persona, che guarda il progetto e accetta o rifiuta.
- **Requisiti coperti:** RF-11 (inviti), RF-12 (membri), RF-13 (ricerca persone), RF-15 (notifiche), RF-06 (profilo).
- **Verdetto:** ✅ Approvata.
- **Come:**
  - Ricerca persone: filtri per competenza, livello, disponibilità, percorso; card con avatar + pallino disponibilità, competenze e anteprima delle prove.
  - Bottone "Invita nel progetto" sul profilo (visibile solo a chi possiede almeno un progetto con ruoli aperti): si sceglie **progetto e ruolo** + messaggio facoltativo.
  - Stati dell'invito: in attesa → accettato / rifiutato / ritirato / scaduto (es. 14 giorni). Accettato = entra nel team e il ruolo si chiude.
  - Niente inviti doppi per la stessa persona e ruolo; avviso (non blocco) se la persona è 🔴.
  - Casella: pagina "Inviti e candidature" con ricevuti / inviati, + notifica interna (campanella).
  - Profilo a 3 schede: **Competenze** (con prove e livello) · **Progetti** (in corso e conclusi, con il ruolo avuto) · **Proposte** (progetti creati dalla persona, aperti).
- **Fuori scope:** chat tra utenti (il messaggio dell'invito basta).

---

### 5. Area admin

- **Idea:** sezione dell'app visibile solo al ruolo Amministratore, al posto di un pannello esterno.
- **Requisiti coperti:** RF-02, RF-03, RF-05, RF-16.
- **Verdetto:** ✅ Approvata.
- **Come:**
  - **Dashboard:** contatori di ciò che è in attesa (utenti, segnalazioni, competenze proposte).
  - **Utenti da approvare (RF-02):** lista account in attesa → Approva / Rifiuta (motivo facoltativo); esito notificato all'utente.
  - **Gestione utenti (RF-03):** lista con filtri per ruolo e stato; cambio ruolo, sospendi/riattiva (revoca immediata dei token); gestione dei domini email ammessi.
  - **Cataloghi (RF-05):** percorsi di studio e competenze per area; aggiungi, modifica, disattiva (mai cancellare); approvazione delle competenze proposte dagli utenti.
  - **Segnalazioni (RF-16):** coda di progetti, profili e prove segnalati con motivo → archivia / nascondi contenuto / sospendi autore; log di chi ha fatto cosa e quando.
- **Note:** resta da fissare l'elenco degli eventi che generano notifiche (RF-15).

---

### 6. Ciclo del progetto, candidature, membri, notifiche, ruolo Docente

- **Requisiti coperti:** RF-08, RF-09, RF-10, RF-12, RF-15.
- **Verdetto:** ✅ Approvata.
- **Stati del progetto:** aperto → in lavorazione → concluso.
  - Aperto: visibile nel feed, ruoli aperti, si accettano candidature e inviti.
  - In lavorazione: team al lavoro; si possono ancora riaprire ruoli se servono.
  - Concluso: sola lettura, finisce nella scheda "Progetti" dei profili dei membri.
- **Candidatura:** speculare all'invito. Ci si candida a un ruolo con un messaggio; il proprietario accetta o rifiuta. Stati: in attesa → accettata / rifiutata / ritirata / scaduta.
- **Gestione membri:** rimozione di un membro, uscita volontaria, passaggio di proprietà. **Ogni azione richiede una motivazione obbligatoria** e finisce in un log (chi, cosa, quando, perché), visibile ai membri del progetto e all'admin.
- **Notifiche (base):**
  - candidatura ricevuta (al proprietario) / esito della propria candidatura (al candidato);
  - invito ricevuto / esito dell'invito inviato;
  - rimozione da un progetto (con motivazione), uscita di un membro (notificata a **tutti** i membri, 11/12), passaggio di proprietà;
  - candidatura o invito scaduto o annullato (11/12);
  - cambio di stato di un progetto di cui si è membri;
  - account approvato / rifiutato; prova o competenza proposta approvata.
  - Altri eventi da aggiungere più avanti.
- **"Le mie candidature":** modale (o pagina) con tutte le candidature inviate e il loro stato, per vedere a colpo d'occhio quali aspettano ancora risposta. Stessa cosa per gli inviti inviati.
- **Ruolo Docente:** stessi permessi dello Studente. Cambia solo il **tag "Docente"** visibile su profilo, card e risultati di ricerca. Unico ruolo con permessi diversi: Amministratore.

---

### 7. Reel dei progetti

- **Idea:** pagina con video brevi verticali dei progetti, scrollabili uno per schermata come i Reels. Più d'impatto delle immagini per presentare un'idea.
- **Requisiti coperti:** nessuno in più (rafforza RF-08, vetrina dei progetti).
- **Verdetto:** ⏳ Se avanza tempo.
- **Come:** un video per progetto (max 60 s, 9:16), caricato dal proprietario; pagina `/reel` con scroll-snap, play solo quando il video è visibile, audio spento all'inizio; bottoni Vedi progetto e Candidati. Dettagli in `mappa-pagine.md`.
- **Note:** video nel volume Docker; controllo di formato e durata nel backend; i video vanno segnalabili come i progetti.

---

### 8. Chat: messaggi diretti con immagini e file

- **Idea:** poter contattare le persone direttamente dall'app, senza passare a WhatsApp o email. Solo **chat dirette** tra due persone (es. chiedere a qualcuno se gli interessa un progetto prima di invitarlo, o fare una domanda al proprietario prima di candidarsi), con **immagini e file**. Niente chat di team: i team si organizzano come preferiscono (deciso il 10/12).
- **Requisiti coperti:** nessuno obbligatorio in più; rafforza RF-10, RF-11 e RF-13 (trovare persone e mettersi d'accordo) e usa RF-16 (messaggi segnalabili).
- **Verdetto:** ✅ Richiesta da Alessio come fondamentale (10/12). Confermati: solo dirette, immagini e file subito, admin che legge solo i messaggi segnalati.
- **Come:**
  - pagina **Chat** (lista + conversazione) nella barra in basso al posto di Casella; la Casella si apre dalla campanella ✅ confermato;
  - bottone **Messaggio** sul profilo, "Scrivi" su candidature e inviti, "Scrivi al proprietario" nel dettaglio progetto;
  - allegati: immagini (JPG, PNG, WebP fino a 5 MB) e file (PDF, Office, ZIP, TXT fino a 10 MB), max 5 per messaggio, nel volume Docker e scaricabili solo dai due partecipanti ✅ limiti confermati l'11/12;
  - in cima alla conversazione una **scheda di contesto** ("Riguardo a: Programmatore Vue · App aule studio") se nasce da candidatura, invito o progetto;
  - tempo reale con WebSocket (gateway NestJS + Socket.IO), ripiego su aggiornamento ogni 10 s;
  - messaggi fuori dalla campanella, con un contatore proprio sull'icona Chat ✅ (11/12).
- **Fuori scope (prima versione):** vocali, video, reazioni, chat di gruppo, notifiche email per i messaggi.
- **Note:** l'admin non chatta e legge solo i messaggi segnalati (più un po' di contesto); una persona sospesa non può più scrivere. Tabelle e permessi in `modello-dati-e-permessi.md` (§1, §4, §5.6), pagine in `mappa-pagine.md` (U10, U11).

---

### 9. Nome e identità: Nido

- **Idea:** l'app si chiama **Nido**: il posto dove le idee dei progetti nascono e crescono.
- **Verdetto:** ✅ Deciso (10/12).
- **Come:**
  - logo: **uovo stilizzato** (forma semplice, leggibile anche a 24 px come favicon e icona dell'app), accanto alla scritta "nido";
  - il tasto **Nuovo progetto** nella barra in basso (mobile) e in alto (desktop) è un **uovo con il +** al posto del semplice +;
  - testi a tema dove non disturbano, es. stato vuoto della home "Il nido è ancora vuoto: crea il primo progetto".
- **Note:** il nome compare nei testi di vue-i18n (`app.name`), nel `<title>`, nelle email (verifica, reset password, approvazione) e nel manifest PWA se lo faremo.

---

### N. _Titolo idea_ (modello da copiare)

- **Idea:**
- **Requisiti coperti:** RF-…
- **Verdetto:** ✅ Approvata / ⏳ Se avanza tempo / ❌ Scartata
- **Come:**
- **Fuori scope:**
- **Note:**

---

## Domande aperte (da allineare con Alessio)

**Tecnica**
- [x] Modello dati e diagramma ER: in `modello-dati-e-permessi.md` (v4, 11/12).
- [x] ORM: **Prisma**.
- [x] Matrice dei permessi: in `modello-dati-e-permessi.md` §5. Decisi l'11/12: candidature ricevute visibili solo al proprietario; profilo segnalato nascondibile o account sospeso; approvazione account solo dopo la verifica dell'email.
- [ ] Mappa delle pagine e wireframe (feed, dettaglio progetto, profilo a 3 schede, ricerca persone, casella, **chat**, area admin).
- [x] Chat: solo dirette, con immagini e file, Chat nella barra in basso al posto di Casella.
- [x] Chat: limiti degli allegati (immagini 5 MB, file 10 MB, max 5) e contatore separato dalla campanella (11/12). Tempo reale con WebSocket (gateway NestJS) come proposto.
- [x] Backend: **NestJS**.
- [x] Consegna: **18/12** (11/12). Esposizione 26–27/01 ancora da verificare.
- [x] Immagini: **volume Docker**.
- [x] Libreria UI: **PrimeVue**, più componenti/librerie nostre dove serve. Prima si fa il wireframe.
- [ ] Setup: struttura del repo **monorepo front + back (deciso)**, Docker Compose, CI (build, lint, test), seed con admin iniziale e dati demo.
- [x] E2E Playwright: registrazione → approvazione → crea progetto → candidatura → accettazione.

**Consegna e organizzazione**
- [x] Divisione del lavoro: **lavoriamo insieme** su tutto.
- [ ] WBS, Gantt, ruoli e rischi: **su FigJam** (deciso l'11/12), fino alla consegna del 18/12.
- [x] Demo: **server locale** (VPS come alternativa), con credenziali per ruolo.
- [ ] Documento di progetto, README, licenza AGPL-3.0, config di esempio.
- [ ] Come dichiarare l'uso dell'IA nel README.
- [ ] Esposizione: 26/27 gennaio (da verificare); consegna del lavoro il **18 dicembre**. Scadenze intermedie da fissare.
