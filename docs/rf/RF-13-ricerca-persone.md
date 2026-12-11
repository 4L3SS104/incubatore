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
- [ ] Ricarica della pagina = stessi filtri e risultati
- [ ] Profili nascosti e account non attivi non compaiono
- [ ] Usabile da tastiera e su mobile
