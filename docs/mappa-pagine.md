# Mappa delle pagine — bozza

**Nido** (progetto Incubatore ITS) · Bozza v4 (chiuse le domande aperte) · 11 dicembre 2026
Base: `idee-progetto.md` (idee 1–6) e `modello-dati-e-permessi.md` (modello e permessi confermati).
Serve come base per il wireframe. Stack: Vue 3 + Vue Router + Pinia + vue-i18n + **PrimeVue 4** (4.5.5, licenza MIT: la 5 richiede una chiave, vedi ADR-002).

> v4 (11/12): limiti allegati confermati (immagini 5 MB, file 10 MB, max 5); contatore Chat separato dalla campanella; approvazione solo con email verificata; Segnalazioni: profilo nascondibile o account sospeso; notifiche anche per richieste scadute o annullate.
>
> v3: aggiunta la **Chat** (solo messaggi diretti tra due persone, con immagini e file), pagine U10–U11. La Chat entra nella barra in basso al posto di Casella, che si apre dalla campanella in alto. ✅ Confermato
>
> v2: home in stile social, nuova pagina **Esplora** per le ricerche (progetti, ruoli, persone), barra in basso come Instagram. Le altre scelte della v1 sono confermate. Esito e punti ancora aperti in fondo (§7).

---

## 1. Panoramica

| # | Pagina | Rotta | Chi la vede | RF |
|---|---|---|---|---|
| A1 | Accedi | `/accedi` | ospite | 04 |
| A2 | Registrati | `/registrati` | ospite | 01 |
| A3 | Verifica email | `/verifica-email?token=…` | ospite | 01 |
| A4 | Password dimenticata | `/password-dimenticata` | ospite | 04 |
| A5 | Reimposta password | `/reimposta-password?token=…` | ospite | 04 |
| A6 | Informativa sulla privacy | `/privacy` | tutti | RN-05 |
| U1 | Onboarding (3 passi) | `/benvenuto` | utente | 05, 06 |
| U2 | **Home** (feed dei progetti, stile social) | `/` | utente, admin | 08 |
| U2b | **Esplora** (ricerca progetti, ruoli e persone) | `/esplora` | utente, admin | 13, 14 |
| U3 | **Dettaglio progetto** | `/progetti/:id` | utente, admin | 08–12, 16 |
| U4 | Crea / modifica progetto | `/progetti/nuovo` · `/progetti/:id/modifica` | utente · proprietario | 08, 09 |
| U5 | **Ricerca persone** = scheda Persone di Esplora | `/esplora?scheda=persone` | utente, admin | 13 |
| U6 | **Profilo a 3 schede** | `/utenti/:id` (il mio: `/profilo`) | utente, admin | 06, 07, 11 |
| U7 | Modifica profilo | `/profilo/modifica` | utente | 06, 07 |
| U8 | **Casella** (notifiche, inviti e candidature ricevuti) | `/casella` | utente (admin: solo notifiche) | 10, 11, 15 |
| U10 | **Chat** (lista delle conversazioni) | `/chat` | utente | idea 8 |
| U11 | **Conversazione** (diretta, con immagini e file) | `/chat/:id` (desktop: stessa pagina, a destra della lista) | utente | idea 8 |
| M1 | **Modale "Le mie richieste"** (candidature e inviti inviati) | si apre ovunque, link diretto `?richieste=1` | utente | 10, 11 |
| M2 | Modali di servizio (candidati, invita, motivazione, segnala…) | — | vedi §4 | 10–12, 16 |
| AD1 | **Area admin**: dashboard | `/admin` | admin | 02, 03, 05, 16 |
| AD2 | Utenti da approvare | `/admin/approvazioni` | admin | 02 |
| AD3 | Gestione utenti | `/admin/utenti` | admin | 03 |
| AD4 | Domini email ammessi | `/admin/domini` | admin | 01, 03 |
| AD5 | Cataloghi (percorsi, aree, competenze, proposte) | `/admin/cataloghi` | admin | 05 |
| AD6 | Segnalazioni | `/admin/segnalazioni` | admin | 16 |
| AD7 | Log admin | `/admin/log` | admin | 02, 03, 05, 16 |
| E1 | Pagina non trovata / non accessibile | `/:pathMatch(.*)*` | tutti | — |

Le rotte sono in italiano perché sono visibili all'utente; i nomi delle rotte nel codice restano in inglese (`name: 'project-detail'`).

---

## 2. Layout e navigazione comune

Tre layout, scelti dal campo `meta.layout` della rotta.

| Layout | Usato da | Struttura |
|---|---|---|
| `AuthLayout` | A1–A5 | card centrata con il logo di Nido (uovo stilizzato + "nido"), nessun menu |
| `AppLayout` | U1–U8 | barra in alto (desktop) · barra in basso con 4 icone (mobile) |
| `AdminLayout` | AD1–AD7 | barra in alto + menu laterale dell'area admin |

**Logo e nome:** l'app si chiama **Nido**; il logo è un **uovo stilizzato** con la scritta "nido". Il tasto **Nuovo progetto** è un **uovo con il +** (mobile: icona al centro della barra in basso; desktop: bottone "Nuovo progetto" con l'uovo). ✅ Deciso

**Barra in alto (utente, desktop):** logo → Home · Esplora (con campo di ricerca rapido) · **Chat (con contatore dei non letti)** · bottone "Nuovo progetto" · campanella con contatore (apre un'anteprima delle ultime notifiche, link a Casella) · avatar con menu: Il mio profilo, Le mie richieste (modale M1), Modifica profilo, Esci.
**Barra in alto (admin):** Home · Esplora · **Area admin** (con contatore delle cose in attesa) · campanella · avatar (Esci). Niente "Nuovo progetto" e niente "Le mie richieste": l'admin non partecipa ai progetti.
**Mobile (come Instagram):** barra in basso fissa con 5 icone. **v3 ✅ Confermato: Home · Esplora · Nuovo (+) · Chat (con contatore) · Profilo (avatar)**; la Casella si apre dalla **campanella** nella barra sottile in alto (con contatore), come la pagina notifiche di Instagram. Così le due cose "che arrivano a me" restano separate: messaggi in Chat, notifiche/inviti/candidature in Casella. (v2: Home · Esplora · Nuovo · Casella · Profilo.) Il menu dell'account (Le mie richieste, Modifica profilo, Esci) si apre dalla pagina del proprio profilo con un'icona ☰, come su Instagram. Per l'admin la barra in basso è Home · Esplora · Admin · Casella · Profilo (l'admin non usa la chat).

**Guard del router** (`router.beforeEach`):
- all'avvio dell'app si chiama `/auth/refresh` per recuperare l'access token (vedi ADR auth); finché non risponde si mostra uno spinner;
- `meta.guest`: solo ospiti (A1–A5); un utente loggato va al feed;
- `meta.auth`: serve il login, altrimenti `/accedi?redirect=…`;
- `meta.roles: ['ADMIN']`: area admin; gli altri vanno a E1 (403);
- utente con `onboardingDoneAt` vuoto: al primo accesso va a `/benvenuto` (una volta sola, poi può saltare);
- l'admin dopo il login va a `/admin`, l'utente a `/`.

Le guard del frontend servono solo per l'esperienza d'uso: i permessi veri li controlla il backend.

**PrimeVue comuni:** `Menubar`, `Avatar`, `OverlayBadge` (campanella), `Popover` (anteprima notifiche), `Menu` (menu avatar), `Toast` + `ToastService` (esiti delle azioni), `ConfirmDialog` + `ConfirmationService` (conferme), `Skeleton` (caricamento), `Message` (avvisi in pagina). Per l'area admin: i componenti `Sidebar*` di PrimeVue 5 (`SidebarLayout`, `SidebarMenu`…).

**Componenti nostri riusati ovunque:**
- `AvailabilityDot` — pallino 🟢🟡🔴⚪ su avatar, card e risultati (con testo per l'accessibilità, non solo colore);
- `UserChip` — avatar + nome + pallino + tag "Docente";
- `ProjectCard` — card del feed e delle schede del profilo;
- `SkillTag` — competenza + livello + badge "dimostrata";
- `StatusTag` — stato di progetto, ruolo, richiesta (colori fissi, testo da i18n);
- `ReasonDialog` — modale con motivazione obbligatoria (rimozione, uscita, passaggio di proprietà, eliminazione, rifiuto account, sospensione).

---

## 3. Pagine

### A. Accesso (ospite)

**A1 · Accedi** — `/accedi`
- Contenuti: email, password, link "Password dimenticata?", link "Registrati".
- Azioni: Accedi. Errori in chiaro: credenziali errate, troppi tentativi, account in attesa di approvazione, rifiutato (con motivo), sospeso, email non verificata.
- PrimeVue: `Card`, `InputText`, `Password` (senza indicatore di forza), `Button`, `Message`, `FloatLabel`.

**A2 · Registrati** — `/registrati`
- Contenuti: nome, cognome, email (con suggerimento "usa l'email della scuola"), password, conferma password, percorso di studio (facoltativo), casella obbligatoria "Ho letto l'informativa sulla privacy e la accetto" con il link alla pagina.
- Azioni: Registrati → schermata di conferma nella stessa pagina: "Ti abbiamo mandato un'email di verifica. Dopo la verifica l'account dovrà essere approvato dalla segreteria".
- Errori: dominio non ammesso, email già registrata.
- PrimeVue: `InputText`, `Password` (con indicatore di forza), `Select`, `Button`, `Message`.

**A3 · Verifica email** — `/verifica-email?token=…`
- Contenuti: esito (verificata / link scaduto o già usato) e stato dell'account ("in attesa di approvazione").
- Azioni: Reinvia email (se scaduto), Vai all'accesso.

**A4 · Password dimenticata** — email → messaggio sempre uguale ("se l'email esiste ti abbiamo scritto"), per non rivelare quali account esistono.

**A5 · Reimposta password** — nuova password + conferma → "Password cambiata, tutte le sessioni sono state chiuse" → Accedi. Con il link di un account appena creato da un admin chiede anche di accettare l'informativa.

**A6 · Informativa sulla privacy** — `/privacy` — quali dati si raccolgono, perché, chi li vede, per quanto tempo. Si apre anche senza login; link da Accedi, Registrati e Modifica profilo.

### U. App (utente Studente / Docente; l'admin vede alcune pagine in sola lettura)

**U1 · Onboarding** — `/benvenuto`
- Contenuti: 3 passi — (1) percorso di studio → (2) aree in cui ti senti più forte → (3) competenze del catalogo suggerite dalle aree scelte, ognuna con livello base / intermedio / avanzato. Facoltativo in fondo: disponibilità.
- Azioni: Avanti, Indietro, **Salta** (riproponibile da Modifica profilo), Fine → profilo. Link "Non trovi una competenza? Proponila" (vedi M2).
- PrimeVue: `Stepper` (`StepList`, `Step`, `StepPanels`, `StepPanel`), `Select`, `SelectButton` (aree e livello), `AutoComplete` (competenze), `Chip`.

**U2 · Home** — `/`
- È la pagina "social": un feed unico, verticale, che mostra i progetti come post. Niente filtri: chi vuole cercare va in Esplora.
- Ordine **solo per data**, dai più recenti. ✅ Confermato (niente scheda "Per te")
- Post (card grande, una colonna su mobile, larga al massimo ~600 px su desktop): intestazione con `UserChip` del proprietario e data ("3 giorni fa"); immagine grande; titolo, stato, prime righe della descrizione; riga di badge dei ruoli aperti con posti liberi ("Programmatore 1/2"), evidenziati quelli adatti a me.
- Azioni sul post: apri dettaglio (click su immagine o titolo), **Candidati** (apre il dettaglio sul ruolo), apri profilo del proprietario, copia link.
- Su desktop una colonna laterale, come Instagram: il mio `UserChip` con disponibilità, "Persone che potrebbero servirti" (3 profili con le competenze richieste dai miei progetti aperti) e "Competenze più cercate" (link a Esplora già filtrata).
- Stato vuoto: "Ancora nessun progetto" + "Crea il primo".
- Admin: vede anche i progetti nascosti, con un'etichetta "Nascosto".
- Fuori scope (come deciso): like, commenti, follower, storie.
- **Scroll infinito** ✅: si caricano 10 post alla volta quando si arriva in fondo (`IntersectionObserver` su un elemento sentinella; l'API usa una paginazione a cursore sulla data). Per l'accessibilità: annuncio "Caricati altri 10 progetti" a lettore di schermo, e il footer non va messo sotto il feed.
- PrimeVue: `Card`, `Image`, `Tag`, `Badge`, `Avatar`, `Skeleton` (post in caricamento), `ProgressSpinner` (in fondo mentre carica).

**U2b · Esplora** — `/esplora`
- È la pagina delle **ricerche**, come la lente di Instagram: un campo di ricerca in alto e tre schede.
- Schede (`?scheda=progetti|ruoli|persone`):
  - **Progetti** — filtri: testo, competenze richieste, area, stato, "solo con ruoli aperti". Risultati in **griglia di miniature** (immagine + titolo + stato), come la griglia di Esplora su Instagram. Senza ricerca mostra i progetti aperti più recenti.
  - **Ruoli** — un risultato per ruolo aperto (non per progetto): titolo del ruolo, progetto, competenze richieste con livello minimo, posti liberi, bottone Candidati. Filtri: competenza, area, livello, "adatti a me". È la risposta diretta a "cerco un ruolo" (RF-14).
  - **Persone** — la ricerca persone (U5).
- Il testo scritto nel campo resta quando si cambia scheda (cerco "Vue" → progetti, ruoli o persone con Vue).
- Tutti i filtri stanno nella query string: il link si condivide e il tasto indietro funziona.
- Su mobile i filtri si aprono in un pannello dal basso.
- PrimeVue: `IconField` + `InputText` (ricerca), `Tabs`, `DataView` (griglia / lista) + `Paginator`, `MultiSelect`, `Select`, `ToggleSwitch`, `Drawer` (`position="bottom"`, filtri su mobile), `Tag`, `Card`.

**U3 · Dettaglio progetto** — `/progetti/:id`
Intestazione sempre visibile: immagine, titolo, stato, proprietario, data di creazione, pulsanti (cambiano per chi guarda, vedi tabella).
Schede (`Tabs`):

| Scheda | Contenuto | Chi la vede |
|---|---|---|
| Panoramica | descrizione; **ruoli ricercati** con competenze richieste (livello minimo), posti occupati/totali, stato; bottone "Candidati" sui ruoli aperti | tutti |
| Team | membri attivi con il ruolo; sezione "Ex membri" con il ruolo avuto | tutti |
| Candidature | candidature ricevute in attesa, per ruolo: messaggio, profilo del candidato (`UserChip` + competenze), Accetta / Rifiuta; inviti inviati in attesa, con Ritira | solo proprietario ✅ |
| Storico | log del progetto: chi, cosa, quando, perché | membri attivi, proprietario, admin |

Pulsanti per chi guarda:

| Chi guarda | Pulsanti |
|---|---|
| Utente (non membro) | Candidati (su un ruolo), Segnala |
| Membro | Esci dal progetto (motivazione), Segnala ❌ (è anche suo) |
| Proprietario | Modifica, Cambia stato, Gestisci ruoli e posti, Rimuovi membro, Passa proprietà, Elimina (motivazione) |
| Admin | Nascondi / Ripristina; vede lo storico anche dei progetti eliminati |

- Stati particolari: `CONCLUSO` e `ABBANDONATO` → banner "sola lettura" e niente pulsanti di modifica; nascosto → banner per il proprietario "Nascosto dalla moderazione"; eliminato → 404 per tutti tranne l'admin.
- Se chi guarda ha già una candidatura in attesa su un ruolo: al posto di "Candidati" c'è "Candidatura inviata · Ritira".
- PrimeVue: `Tabs` (`TabList`, `Tab`, `TabPanels`, `TabPanel`), `Image`, `Tag`, `MeterGroup` o `ProgressBar` (posti), `DataTable` (candidature), `Timeline` (storico), `SplitButton` (Cambia stato), `Menu` (azioni sul membro), `Dialog`.

**U4 · Crea / modifica progetto** — `/progetti/nuovo`, `/progetti/:id/modifica`
- Contenuti: titolo, descrizione, immagine (anteprima); elenco dei ruoli: titolo, descrizione breve, numero di posti, competenze richieste con livello minimo. Almeno un ruolo per pubblicare.
- Azioni: Aggiungi ruolo, Rimuovi ruolo, Pubblica / Salva, Annulla. In modifica: i posti non scendono sotto quelli occupati (messaggio inline); ogni cambio di posti finisce nel log.
- Modifica bloccata se `CONCLUSO` (redirect al dettaglio).
- **Una sola pagina con un form**, non un wizard: il progetto è corto. ✅ Confermato
- PrimeVue: `InputText`, `Textarea`, `FileUpload` (modalità base, un'immagine), `InputNumber` (posti), `AutoComplete` o `MultiSelect` (competenze), `Select` (livello), `Fieldset` o `Panel` (un blocco per ruolo), `Button`.

**U5 · Ricerca persone** — scheda Persone di Esplora (`/esplora?scheda=persone`)
- Contenuti: filtri (competenza, livello minimo, disponibilità, percorso di studio, solo docenti, nome); risultati a card: avatar con pallino, nome, tag "Docente", percorso, 3–4 competenze principali con badge "dimostrata", anteprima delle prove (miniature).
- Azioni: apri profilo; filtri salvati nella query string.
- **"Invita" solo dal profilo**, non dalla card (come nell'idea 4). ✅ Confermato
- PrimeVue: `DataView` + `Paginator`, `MultiSelect`, `Select`, `SelectButton` (disponibilità), `Card`, `Avatar`, `Tag`, `Image`.

**U6 · Profilo a 3 schede** — `/utenti/:id` (il proprio: `/profilo`, stessa pagina)
- Intestazione: avatar con pallino, nome, tag "Docente", percorso, bio; disponibilità per esteso (stato, "fino al", ore a settimana, per cosa).
- Schede:
  - **Competenze** — per area: competenza, livello, badge "dimostrata"; ogni competenza si apre e mostra 1–3 prove (titolo, link, immagine). Sulla prova: Segnala.
  - **Progetti** — progetti in corso e conclusi di cui è o è stato membro, con il ruolo avuto (`ProjectCard` piccola).
  - **Proposte** — progetti creati dalla persona e ancora aperti.
- Azioni:
  - profilo di un altro: **Invita nel progetto** (solo se chi guarda possiede almeno un progetto con ruoli aperti) → modale M2; Segnala profilo;
  - il proprio profilo: Modifica profilo, Le mie richieste;
  - admin: vede anche le prove nascoste; Nascondi prova / profilo.
- PrimeVue: `Avatar`, `Tag`, `Tabs`, `Accordion` (competenze con prove), `Image` (anteprima ingrandibile), `Chip`, `Button`.

**U7 · Modifica profilo** — `/profilo/modifica`
- Sezioni (`Tabs` o colonna unica con ancore): **Dati** (nome, bio, avatar, percorso, anno di corso, fino a 5 link esterni) · **Competenze** (aggiungi dal catalogo, livello, prove 0–3 con titolo, link e immagine; Proponi nuova competenza) · **Disponibilità** (semaforo, "fino al": 1 settimana / 1 mese / data, ore a settimana, per cosa, che contributo) · **Account** (cambio password, rifai onboarding).
- Salvataggio per sezione, non globale.
- Admin: solo Dati e Account. **[DA CONFERMARE, già nel modello]**
- PrimeVue: `InputText`, `Textarea`, `FileUpload`, `Select`, `AutoComplete`, `SelectButton` (semaforo e livello), `DatePicker`, `InputNumber`, `CheckboxGroup` (per cosa), `Password`, `DataTable` o lista (competenze), `Dialog` (aggiungi prova).

**U8 · Casella** — `/casella`
Raccoglie **quello che arriva a me**; quello che ho inviato sta nella modale M1.
- Schede:
  - **Notifiche** — tutte (comprese candidature e inviti scaduti o annullati, e l'uscita di un membro, che arriva a tutti i membri), dalle più recenti, non lette evidenziate; click → apre la cosa collegata (progetto, profilo, richiesta) e la segna come letta; "Segna tutte come lette".
  - **Inviti ricevuti** — progetto, ruolo, chi invita, messaggio, scadenza; Accetta / Rifiuta / Vedi progetto. Filtro: in attesa / tutti.
  - **Candidature ricevute** — solo se possiedo progetti: elenco unico di tutte le candidature in attesa sui miei progetti, con Accetta / Rifiuta (le stesse della scheda Candidature del dettaglio).
- La campanella in alto mostra le ultime 5 notifiche in un `Popover`, con link "Vedi tutte".
- Admin: solo la scheda Notifiche (in pratica poche, l'admin lavora dalla dashboard).
- PrimeVue: `Tabs` con `Badge` sul titolo della scheda, `DataView` o lista, `Button`, `Tag`, `SelectButton` (filtro).

**U10 · Chat** — `/chat`
- Lista delle conversazioni, dalla più recente: avatar con pallino di disponibilità, nome, anteprima dell'ultimo messaggio ("📷 Foto" / "📎 nome-file.pdf" se è un allegato), ora, contatore dei non letti (in grassetto). Icona campanella barrata se silenziata.
- In alto: campo "Cerca nelle chat" e filtro a pillole **Tutte · Non lette**. Bottone ✏️ "Nuovo messaggio" → cerca una persona (stessa ricerca di Esplora › Persone, ridotta).
- Azioni su una riga (swipe su mobile, menu ⋯ su desktop): Silenzia, Archivia.
- Stato vuoto: "Nessuna conversazione. Scrivi a qualcuno dal suo profilo".
- Desktop: due colonne, lista a sinistra (360 px) e conversazione aperta a destra.
- PrimeVue: `IconField` + `InputText`, `SelectButton` (filtro), `Avatar`, `OverlayBadge`/`Badge`, `Menu`, `Skeleton`.

**U11 · Conversazione** — `/chat/:id`
- Intestazione: avatar con pallino di disponibilità + nome + tag "Docente". Click → profilo. Menu ⋯: Vedi profilo, Foto e file (galleria degli allegati della chat), Silenzia, Archivia, Segnala.
- Messaggi a bolle raggruppate per giorno ("Oggi", "Ieri", data); i miei a destra, gli altri a sinistra. "modificato" e "Messaggio eliminato" in grigio. Spunta "letto" **[DA CONFERMARE]**.
- **Allegati:** immagini come anteprima dentro la bolla (più immagini in una griglia 2×2), tap → a tutto schermo con Scarica; file come riga con icona del tipo, nome, peso e Scarica.
- **Scheda di contesto** quando la chat nasce da una candidatura, un invito o dal dettaglio di un progetto ("Scrivi al proprietario"): piccola card fissata in alto "Riguardo a: Programmatore Vue · App aule studio" con link. È il punto in più rispetto a una chat qualsiasi: si capisce subito di cosa si parla.
- Barra di scrittura: bottone 📎 (Foto o File; su mobile anche Fotocamera) + campo di testo che cresce fino a 5 righe + Invia (Invio per inviare, Maiusc+Invio per andare a capo su desktop). Gli allegati scelti compaiono sopra il campo come miniature con ✕ e barra di caricamento; max 5 per messaggio (immagini JPG/PNG/WebP fino a 5 MB, file PDF/Office/ZIP/TXT fino a 10 MB ✅), errore in chiaro se il tipo o il peso non va. I link diventano cliccabili. Su desktop si può anche trascinare un file nella conversazione.
- Su un messaggio (tenere premuto / hover): Modifica e Elimina (i miei), Segnala (degli altri), Copia.
- Persona sospesa → banner "Non puoi più scrivere a questa persona" al posto del campo.
- Si caricano gli ultimi 30 messaggi, i precedenti con lo scroll verso l'alto (cursore sulla data). Per l'accessibilità: `aria-live="polite"` sui messaggi nuovi.
- **Da dove si apre:** profilo di un'altra persona (bottone **Messaggio** accanto a "Invita nel progetto"), card in Esplora › Persone, riga di una candidatura o di un invito (Casella e dettaglio progetto: "Scrivi"), dettaglio progetto ("Scrivi al proprietario", per chi non è il proprietario).
- PrimeVue: `Avatar`, `Textarea` (`autoResize`), `Button`, `Menu`/`ContextMenu`, `Tag`, `Message` (banner), `Divider` (giorni), `FileUpload` (modalità custom, multipla), `Image` (`preview`), `ProgressBar` (caricamento). Le bolle sono un componente nostro `ChatBubble`.

### M. Modali

**M1 · Le mie richieste** — si apre dal menu avatar e dal profilo; link diretto con `?richieste=1` sulla pagina corrente (così le notifiche possono puntarci).
- Due schede: **Candidature inviate** · **Inviti inviati**. Righe: progetto, ruolo, data, scadenza, stato (`StatusTag`). In alto i conteggi "In attesa: 3".
- Filtro: in attesa (default) / tutte.
- Azioni: Ritira (se in attesa), apri progetto / profilo.
- Su mobile la modale diventa a tutto schermo.
- PrimeVue: `Dialog` (`maximizable` o a schermo intero su mobile), `Tabs`, `DataTable` (desktop) / lista (mobile), `Tag`, `SelectButton`.
- Nome confermato: "Le mie richieste" (copre candidature e inviti). ✅

**M2 · Modali di servizio**

| Modale | Da dove | Contenuti |
|---|---|---|
| Candidati | U3, ruolo aperto | ruolo (già scelto), competenze richieste, messaggio |
| Invita nel progetto | U6 | progetto (solo i miei con ruoli aperti) → ruolo → messaggio facoltativo; avviso se la persona è 🔴 o già invitata |
| Rispondi a candidatura / invito | U3, U8 | Accetta / Rifiuta + messaggio facoltativo |
| Motivazione (`ReasonDialog`) | U3, AD2, AD3, AD6 | testo obbligatorio; usata per rimuovi, esci, passa proprietà, elimina (progetto o account), rifiuta account, sospendi |
| Crea utente (`CreateUserDialog`) | AD3 | nome, cognome, email, ruolo |
| Link password (`PasswordLinkDialog`) | AD3 | link monouso con Copia e scadenza; si vede una volta sola |
| Passa proprietà | U3 | scelta tra i membri attivi + motivazione |
| Gestisci ruolo / posti | U3 | posti (min = occupati), chiudi / riapri |
| Segnala | U3, U6 (profilo e prova), U11 (messaggio) | motivo (lista) + dettagli facoltativi |
| Proponi competenza | U1, U7 | nome, area |
| Aggiungi / modifica prova | U7 | titolo, link, immagine |

PrimeVue: `Dialog`, `Select`, `Textarea`, `Message` (avvisi), `ConfirmDialog` per le conferme semplici.

### AD. Area admin (segreteria)

Tutta sotto `/admin`, layout con menu laterale; il menu mostra i contatori delle cose in attesa.

**AD1 · Dashboard** — `/admin`
- Contenuti: tre riquadri con contatore e link — Utenti da approvare · Segnalazioni aperte · Competenze proposte; sotto, le ultime 10 righe del log admin.
- PrimeVue: `Card`, `Badge`, `DataTable` (ridotta), `Button`.

**AD2 · Utenti da approvare** — `/admin/approvazioni`
- Contenuti: account `IN_ATTESA` con email verificata (prima quelli più vecchi): nome, email, dominio, percorso, data di registrazione. Gli account con email non ancora verificata in una sezione a parte, **senza** il tasto Approva (si possono solo rifiutare): si approva solo dopo la verifica ✅ (11/12).
- Azioni: Approva, Rifiuta (motivo facoltativo), azioni multiple su più righe selezionate.
- PrimeVue: `DataTable` con selezione multipla, `Toolbar`, `Button`, `Dialog`.

**AD3 · Gestione utenti** — `/admin/utenti`
- Contenuti: tutti gli utenti, filtri per ruolo, stato, testo; colonne nome, email, ruolo, stato, data.
- Azioni: Crea utente, Cambia ruolo (Studente ↔ Docente ↔ Admin), Sospendi / Riattiva (motivazione), Link password, Elimina (motivazione), Apri profilo. Il proprio account e l'ultimo admin attivo non si possono sospendere, declassare o eliminare (pulsanti disattivati con spiegazione).
- PrimeVue: `DataTable` con filtri e paginazione lato server, `Select`, `Tag`, `Menu` (azioni per riga), `IconField`.

**AD4 · Domini email** — `/admin/domini`
- Contenuti: lista domini con attivo / non attivo. Azioni: Aggiungi, Attiva / Disattiva.
- PrimeVue: `DataTable`, `InputText`, `ToggleSwitch`.
- Pagina piccola: si può accorpare in AD3 come scheda. **[DA CONFERMARE]**

**AD5 · Cataloghi** — `/admin/cataloghi`
- Schede: **Percorsi di studio** · **Aree** · **Competenze** (filtro per area, per stato) · **Proposte** (competenze proposte dagli utenti: Approva, eventualmente cambiando nome o area, oppure Rifiuta).
- Azioni: aggiungi, modifica in riga, disattiva / riattiva (mai cancellare).
- PrimeVue: `Tabs`, `DataTable` con modifica in riga (`editMode="row"`), `ToggleSwitch`, `Select`, `Badge` sul titolo della scheda Proposte.

**AD6 · Segnalazioni** — `/admin/segnalazioni`
- Contenuti: coda delle segnalazioni aperte (filtri: tipo progetto / profilo / prova, stato); per ognuna: contenuto segnalato con anteprima e link, chi ha segnalato, motivo, data, quante segnalazioni ha lo stesso contenuto.
- Azioni: Archivia · Nascondi contenuto (per un profilo: **Nascondi profilo**, si vedono solo nome e "Profilo non disponibile") · Sospendi autore (motivazione) · Ripristina contenuto (sui gestiti). ✅ (11/12)
- Layout: lista a sinistra, dettaglio a destra (su mobile: lista → dettaglio).
- PrimeVue: `DataTable` o `Listbox`, `Splitter` o griglia a due colonne, `Tag`, `Button`, `Dialog`.

**AD7 · Log admin** — `/admin/log`
- Contenuti: chi, azione, su cosa (link), motivo, quando; filtri per admin, azione, periodo. Sola lettura.
- PrimeVue: `DataTable` con paginazione lato server, `DatePicker` (intervallo), `Select`.

### ⏳ Se avanza tempo: Reel

**U9 · Reel** — `/reel`
- Pagina a tutto schermo con **video brevi verticali** dei progetti, uno per schermata, che si scorrono con lo swipe (come i Reels). Più d'impatto delle immagini per presentare un'idea.
- Ogni progetto può avere **un video** di presentazione (es. massimo 60 secondi e 50 MB, verticale 9:16), caricato dal proprietario in Crea / modifica progetto.
- Sul video: titolo, stato, proprietario, ruoli aperti; bottoni **Vedi progetto** e **Candidati**. Audio spento all'inizio, si attiva con un tocco; il video parte solo quando è sullo schermo.
- Ordine per data, scroll infinito come la home.
- Barra in basso: Reel prende il posto di una delle icone o si aggiunge come sesta (da decidere quando ci si arriva).
- Come si fa: `<video>` HTML con `scroll-snap` in CSS e `IntersectionObserver` per play/pausa; nessun componente PrimeVue specifico. Il video va nel volume Docker come le immagini; servono controllo di formato e durata lato backend e, idealmente, sottotitoli o descrizione per l'accessibilità.
- Impatto sul modello dati: un campo `videoPath` in `projects` (eventuale `videoPosterPath` per l'anteprima). Anche i video vanno nella moderazione (segnalabili come il progetto).

### E. Errori

**E1 · Non trovata / non accessibile** — messaggio, link al feed. Lo stesso componente gestisce 404 e 403. Su un progetto eliminato o nascosto si mostra "Questo progetto non è più disponibile".

---

## 4. Navigazione tra pagine

```mermaid
flowchart LR
    subgraph Ospite
        A1[Accedi]
        A2[Registrati]
        A3[Verifica email]
        A4[Password dimenticata]
        A5[Reimposta password]
    end

    subgraph App["App (Studente / Docente)"]
        U1[Onboarding]
        U2[Home]
        U2b[Esplora: progetti, ruoli, persone]
        U3[Dettaglio progetto]
        U4[Crea / modifica progetto]
        U6[Profilo 3 schede]
        U7[Modifica profilo]
        U8[Casella]
        M1([Modale: Le mie richieste])
        U10[Chat]
        U11[Conversazione]
    end

    subgraph Admin["Area admin (segreteria)"]
        AD1[Dashboard]
        AD2[Utenti da approvare]
        AD3[Gestione utenti]
        AD4[Domini email]
        AD5[Cataloghi]
        AD6[Segnalazioni]
        AD7[Log admin]
    end

    A2 -->|email di verifica| A3
    A3 --> A1
    A1 --> A4 -->|email con link| A5 --> A1
    A1 -->|primo accesso| U1
    A1 -->|utente| U2
    A1 -->|admin| AD1
    U1 --> U6

    U2 -->|post| U3
    U2 -->|proprietario / suggeriti| U6
    U2b -->|progetto o ruolo| U3
    U2b -->|persona| U6
    U2 -->|Nuovo progetto| U4
    U4 -->|pubblica| U3
    U3 -->|Modifica| U4
    U3 -->|membro / proprietario| U6
    U6 -->|scheda Progetti / Proposte| U3
    U6 -->|il mio profilo| U7
    U7 -->|rifai onboarding| U1
    U8 -->|notifica / invito| U3
    U8 -->|candidato| U6
    U6 -.->|apre| M1
    M1 -->|riga| U3
    U6 -->|Messaggio| U11
    U3 -->|Scrivi al proprietario| U11
    U8 -->|Scrivi al candidato| U11
    U10 --> U11

    AD1 --> AD2 & AD3 & AD5 & AD6 & AD7
    AD3 --> AD4
    AD3 -->|apri profilo| U6
    AD6 -->|contenuto segnalato| U3
    AD6 -->|contenuto segnalato| U6
```

Collegamenti sempre disponibili dalla barra (non disegnati per non affollare il diagramma): Home, Esplora, Nuovo progetto, Casella (campanella), Il mio profilo, Le mie richieste, Area admin (solo admin), Esci.

### Percorsi principali (utili per il wireframe e per il test E2E)

1. **Registrazione → approvazione:** Registrati → Verifica email → (admin) Dashboard → Utenti da approvare → Approva → (utente) Accedi → Onboarding → Profilo.
2. **Crea progetto:** Home → Nuovo progetto → Pubblica → Dettaglio.
3. **Candidatura:** Home (o Esplora → Ruoli) → Dettaglio → Candidati → (proprietario) campanella → Casella / scheda Candidature → Accetta → (candidato) notifica → Dettaglio, ora è nel Team.
4. **Invito:** Esplora → Persone → Profilo → Invita nel progetto → (invitato) Casella → Inviti ricevuti → Accetta.
5. **Moderazione:** Dettaglio → Segnala → (admin) Segnalazioni → Nascondi contenuto.

Il percorso E2E già deciso (registrazione → approvazione → crea progetto → candidatura → accettazione) è 1 + 2 + 3.

---

## 5. Rotte Vue Router (bozza)

```ts
// apps/frontend/src/router/routes.ts
export const routes = [
  // Ospite
  { path: '/accedi',              name: 'login',          component: () => import('@/pages/auth/LoginPage.vue'),          meta: { layout: 'auth', guest: true } },
  { path: '/registrati',          name: 'register',       component: () => import('@/pages/auth/RegisterPage.vue'),       meta: { layout: 'auth', guest: true } },
  { path: '/verifica-email',      name: 'verify-email',   component: () => import('@/pages/auth/VerifyEmailPage.vue'),    meta: { layout: 'auth' } },
  { path: '/password-dimenticata',name: 'forgot-password',component: () => import('@/pages/auth/ForgotPasswordPage.vue'), meta: { layout: 'auth', guest: true } },
  { path: '/reimposta-password',  name: 'reset-password', component: () => import('@/pages/auth/ResetPasswordPage.vue'),  meta: { layout: 'auth', guest: true } },

  // App
  { path: '/',                      name: 'home',            component: () => import('@/pages/home/HomePage.vue'),          meta: { auth: true } },
  { path: '/benvenuto',             name: 'onboarding',      component: () => import('@/pages/profile/OnboardingPage.vue'),     meta: { auth: true, roles: ['STUDENTE', 'DOCENTE'] } },
  { path: '/progetti/nuovo',        name: 'project-new',     component: () => import('@/pages/projects/ProjectFormPage.vue'),   meta: { auth: true, roles: ['STUDENTE', 'DOCENTE'] } },
  { path: '/progetti/:id',          name: 'project-detail',  component: () => import('@/pages/projects/ProjectDetailPage.vue'), meta: { auth: true } },
  { path: '/progetti/:id/modifica', name: 'project-edit',    component: () => import('@/pages/projects/ProjectFormPage.vue'),   meta: { auth: true, roles: ['STUDENTE', 'DOCENTE'] } },
  { path: '/esplora',               name: 'explore',         component: () => import('@/pages/explore/ExplorePage.vue'),        meta: { auth: true } }, // ?scheda=progetti|ruoli|persone
  { path: '/profilo',               name: 'my-profile',      component: () => import('@/pages/profile/ProfilePage.vue'),        meta: { auth: true } },
  { path: '/profilo/modifica',      name: 'profile-edit',    component: () => import('@/pages/profile/ProfileEditPage.vue'),    meta: { auth: true } },
  { path: '/utenti/:id',            name: 'user-profile',    component: () => import('@/pages/profile/ProfilePage.vue'),        meta: { auth: true } },
  { path: '/casella',               name: 'inbox',           component: () => import('@/pages/inbox/InboxPage.vue'),            meta: { auth: true } },
  { path: '/chat',                  name: 'chat',            component: () => import('@/pages/chat/ChatPage.vue'),              meta: { auth: true, roles: ['STUDENTE', 'DOCENTE'] } },
  { path: '/chat/:id',              name: 'chat-thread',     component: () => import('@/pages/chat/ChatPage.vue'),              meta: { auth: true, roles: ['STUDENTE', 'DOCENTE'] } },

  // Admin
  {
    path: '/admin',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { auth: true, roles: ['ADMIN'], layout: 'admin' },
    children: [
      { path: '',             name: 'admin-dashboard', component: () => import('@/pages/admin/DashboardPage.vue') },
      { path: 'approvazioni', name: 'admin-approvals', component: () => import('@/pages/admin/ApprovalsPage.vue') },
      { path: 'utenti',       name: 'admin-users',     component: () => import('@/pages/admin/UsersPage.vue') },
      { path: 'domini',       name: 'admin-domains',   component: () => import('@/pages/admin/DomainsPage.vue') },
      { path: 'cataloghi',    name: 'admin-catalogs',  component: () => import('@/pages/admin/CatalogsPage.vue') },
      { path: 'segnalazioni', name: 'admin-reports',   component: () => import('@/pages/admin/ReportsPage.vue') },
      { path: 'log',          name: 'admin-log',       component: () => import('@/pages/admin/AuditLogPage.vue') },
    ],
  },

  { path: '/:pathMatch(.*)*', name: 'not-found', component: () => import('@/pages/NotFoundPage.vue') },
];
```

La scheda attiva di dettaglio progetto, profilo, casella e cataloghi va nella query (`?scheda=team`), così si può linkare da una notifica e il tasto indietro funziona.

---

## 6. Accessibilità e responsive (da tenere a mente nel wireframe)

- Mobile first: ogni pagina va disegnata prima a 375 px, poi desktop. Le `DataTable` dell'utente diventano liste su mobile; quelle admin possono scorrere in orizzontale.
- Il semaforo non si affida al solo colore: pallino + testo ("Disponibile fino al 20/12") o `aria-label`.
- Ogni modale ha titolo, chiusura con Esc e focus gestito (PrimeVue `Dialog` lo fa già).
- Tutti i testi visibili vanno nei file di vue-i18n (`it.json`), anche stati ed errori.
- Immagini dei progetti e delle prove con testo alternativo (campo facoltativo nel form, altrimenti il titolo).

---

## 7. Esito delle scelte

| # | Scelta | Esito |
|---|---|---|
| 1 | Ricerca progetti solo nei filtri del feed | ❌ **Cambiata:** home in stile social (feed a post, senza filtri) + pagina **Esplora** con le ricerche di progetti, ruoli e persone |
| 2 | Casella = cose ricevute; modale = cose inviate | ✅ Confermata |
| 3 | Modale "Le mie richieste" | ✅ Confermata |
| 4 | Candidature ricevute visibili solo al proprietario | ✅ Confermata |
| 5 | Crea progetto in una sola pagina | ✅ Confermata |
| 6 | "Invita" solo dal profilo | ✅ Confermata |
| 7 | Mobile: barra in basso, rotte in italiano | ✅ Confermata, **barra come Instagram**: Home · Esplora · Nuovo · Casella · Profilo |
| 8 | Ordine della home | ✅ **Solo per data**, dai più recenti (niente "Per te") |
| 9 | Caricamento della home | ✅ **Scroll infinito** |

**Chat (v3, da confermare):**
- ✅ Solo chat dirette, niente chat del team (10/12).
- ✅ Immagini e file subito (10/12).
- ✅ Barra in basso: Chat al posto di Casella, Casella dalla campanella (confermato il 10/12).
- Scheda di contesto in cima alla conversazione quando nasce da candidatura, invito o progetto.
- Spunta "letto" solo nelle chat dirette.

**Decisi l'11/12:**
- ✅ Allegati: immagini 5 MB, file 10 MB, max 5 per messaggio.
- ✅ Contatore della Chat separato dalla campanella.
- ✅ Approvazione degli account solo **dopo** la verifica dell'email.
- ✅ Profilo segnalato: l'admin lo nasconde o sospende l'account.

**Ancora aperti (minori):**
- Onboarding solo al primo accesso, saltabile.
- Domini email in una pagina admin a parte o come scheda di Gestione utenti.
- Modifica profilo dell'admin: solo dati base e account.
