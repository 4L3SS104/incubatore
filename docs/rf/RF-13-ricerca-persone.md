# RF-13 · Ricerca di persone per competenze

> **Passi del Gantt:** 3.5 (backend) · 4.3 (frontend) · **Pagine:** U2b Esplora › Persone (U5) · **Wireframe:** `04-esplora-persone.png`

## Cosa chiede
Trovare persone in base a competenze, livello e disponibilità.

## Decisioni già prese
- Filtri: competenza (anche più di una), **livello minimo**, disponibilità, percorso di studio, solo docenti, nome.
- Card risultato: avatar con pallino, nome, tag "Docente", percorso, 3–4 competenze principali con badge "dimostrata", miniature delle prove. Bottone chat sulla card; **"Invita" solo dal profilo**.
- Tutti i filtri nella **query string** (`/esplora?scheda=persone&…`): il link si condivide e il tasto indietro funziona. Il testo cercato resta quando si cambia scheda.
- Esclusi: admin, account non `ATTIVO`, profili nascosti (tranne per l'admin).
- Su mobile i filtri si aprono in un pannello dal basso (`Drawer position="bottom"`).

## Dati (Prisma)
`User`, `UserSkill`, `SkillProof`, `Skill`.

## Backend · passi
1. `src/search/` (`SearchModule`).
2. `GET /api/search/people?q=&skillIds=&minLevel=&availability=&studyPathId=&onlyTeachers=&page=&limit=` — query Prisma con `some` su `skills`; il livello si confronta con un ordine numerico (BASE=1, INTERMEDIO=2, AVANZATO=3).
3. Ordine: prima chi ha più competenze dimostrate tra quelle cercate, poi disponibilità, poi nome.
4. DTO leggero `PersonResultDto` (niente email).

## Frontend · passi
1. `pages/explore/ExplorePage.vue`: `IconField` + `InputText`, `Tabs` (Progetti · Ruoli · Persone), sincronizzazione filtri ↔ query string (`useRoute`/`router.replace`).
2. Scheda Persone: `DataView` + `Paginator`, `MultiSelect`, `Select`, `SelectButton`, card con `UserChip` e `SkillTag`.

## Test
- Unitario: filtro per livello minimo; account sospesi esclusi.

## Fatto quando
- [x] Ricarica della pagina = stessi filtri e risultati
- [x] Profili nascosti e account non attivi non compaiono
- [x] Usabile da tastiera e su mobile

## Scelte fatte nell'implementazione
- **Rotta**: `GET /api/search/people?q=&skillIds=&minLevel=&availability=&studyPathId=&onlyTeachers=&page=&pageSize=` (pagina da 20, al massimo 50). Serve il login, vale per tutti i ruoli. `skillIds` si può ripetere o separare con virgole, al massimo 10. Parametri sconosciuti o sbagliati: 400.
- **Più competenze = le deve avere tutte**, ognuna almeno al livello minimo. Il livello minimo vale solo per le competenze scelte.
- **Livello minimo**: Prisma non fa `gte` sugli enum, quindi `levelsAtLeast('INTERMEDIO')` dà `['INTERMEDIO', 'AVANZATO']` e la query usa `level: { in: [...] }`.
- **Esclusi**: admin e account non `ATTIVO` sempre; profili nascosti tranne per l'admin.
- **Disponibilità effettiva**: si riusa `availableNowWhere()` di RF-07 ("fino al" scaduto = `DA_AGGIORNARE`).
- **Testo**: ogni parola nel nome, nel cognome o nel nome di una competenza. Mai nell'email, che non è nella risposta.
- **Ordine**: più competenze cercate *dimostrate* (prova non nascosta), poi disponibilità (Disponibile, Poco, Non, Da aggiornare), poi cognome e nome. Prisma non sa ordinare per questo conteggio: il DB filtra, l'ordine si fa in TypeScript e poi si taglia la pagina. Va bene con gli utenti di una scuola (centinaia).
- **Card** (`PersonResultDto`): `UserChip`, percorso, fino a 4 competenze (prima le cercate, poi le dimostrate, poi per livello) con il badge "dimostrata", fino a 3 miniature delle prove non nascoste. Niente email.
- **Link**: chiavi in italiano (`?scheda=persone&q=&competenze=&livello=&disponibilita=&percorso=&docenti=1&pagina=`); i valori di default non si scrivono; un valore sbagliato nel link si ignora. Filtri, scheda e pagina con `router.push` (il tasto indietro torna al passo prima), testo con `router.replace` 300 ms dopo l'ultimo tasto.
- **Risposte vecchie ignorate**: se si cambia filtro mentre una ricerca è in corso, vale solo l'ultima.
- **Interfaccia come il frame 04 del file Figma** (rifatta con RF-14): barra di pillole (Disponibili, Competenze, Livello, Solo docenti, Percorso) e bottone che apre tutti i filtri (dal basso su mobile). Card con avatar e pallino, tag Docente, competenze verdi con ✓ se dimostrate (più il testo "dimostrata" per i lettori di schermo), miniature e numero di prove. Il numero di risultati è in una regione `aria-live`.
- **Bottone chat sulla card**: non c'è, la chat è un extra non ancora fatto. "Invita" resta solo dal profilo.
- **Schede Progetti e Ruoli** di Esplora: per ora "in arrivo", si completano con RF-14.
