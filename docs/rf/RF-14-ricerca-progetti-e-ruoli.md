# RF-14 · Ricerca di progetti e ruoli aperti

> **Passi del Gantt:** 3.5 · 4.3 · **Pagine:** U2b Esplora › Progetti e › Ruoli · **Wireframe:** `02-esplora-progetti.png`, `03-esplora-ruoli-aperti.png`

## Cosa chiede
Trovare progetti e **ruoli aperti** in base a competenze e altri filtri.

## Decisioni già prese
- **Scheda Progetti**: filtri testo, competenze richieste, area, stato, "solo con ruoli aperti". Risultati in **griglia di miniature** (immagine, titolo, stato, n. ruoli aperti). Senza ricerca: progetti aperti più recenti.
- **Scheda Ruoli**: **un risultato per ruolo** (non per progetto): titolo del ruolo, progetto, competenze con livello minimo, posti liberi, bottone **Candidati**. Filtri: competenza, area, livello, **"adatti a me"** (le mie competenze soddisfano i minimi).
- Filtri nella query string, come RF-13. Esclusi progetti eliminati e nascosti (tranne per l'admin).
- La **Home non ha filtri**: chi cerca va in Esplora.

## Backend · passi
1. `GET /api/search/projects?q=&skillIds=&areaId=&status=&onlyOpenRoles=&page=` (testo su titolo e descrizione con `contains`, `mode: 'insensitive'`).
2. `GET /api/search/roles?q=&skillIds=&areaId=&minLevel=&fitsMe=&page=` (solo ruoli `APERTO` di progetti non `CONCLUSO`).
3. "Adatti a me": confronto tra `project_role_skills` e `user_skills` dell'utente corrente (riusare il calcolo `matchesMe` di RF-09).

## Frontend · passi
1. Scheda Progetti: `DataView layout="grid"`, `Tag` stato, badge "N ruoli aperti".
2. Scheda Ruoli: card ruolo con "Adatto a te", `SkillTag`, posti liberi, Candidati (apre la modale di RF-10).
3. Filtri: barra di chip orizzontale + `Drawer` dal basso su mobile.

## Test
- Unitario: "solo con ruoli aperti"; "adatti a me"; progetti `CONCLUSO` esclusi dalla scheda Ruoli.

## Fatto quando
- [x] Le due schede rispondono allo stesso testo cercato
- [x] Candidarsi direttamente dalla scheda Ruoli funziona
- [x] Link condivisibili con i filtri

## Scelte fatte nell'implementazione
- **Rotte**: `GET /api/search/projects?q=&skillIds=&areaId=&status=&onlyOpenRoles=&page=&pageSize=` e `GET /api/search/roles?q=&skillIds=&areaId=&myLevel=&fitsMe=&page=&pageSize=`. Serve il login, valgono per tutti i ruoli. Pagina da 20, al massimo 50.
- **Visibilità** come il feed di RF-08: niente progetti eliminati; i nascosti solo per l'admin e il proprietario.
- **Progetti senza filtro Stato = non conclusi** (Aperto e In lavorazione), dai più recenti; i conclusi solo scegliendo Stato = Concluso. "Solo con ruoli aperti" esclude comunque i conclusi. Ordine e pagina nel DB (`skip`/`take`).
- **Testo**: progetti per titolo, descrizione o competenza richiesta da un ruolo; ruoli per titolo, descrizione, titolo del progetto o competenza. Così "Vue" dà risultati coerenti nelle tre schede di Esplora.
- **Competenze** (tutte): per i progetti, per ognuna c'è un ruolo che la richiede. **Area**: almeno una competenza richiesta è dell'area.
- **Il mio livello** (nel documento era `minLevel`, nella rotta è `myLevel` perché il verso è opposto a RF-13): compaiono i ruoli che chiedono **al massimo** quel livello, per le competenze scelte o per tutte. In Prisma: `skills: { none: { minLevel: { in: livelliPiùAlti } } }`; un livello minimo vuoto non blocca mai.
- **Ruoli**: solo `APERTO` di progetti non `CONCLUSO`. "Adatto a te" riusa `toRole`/`matchesRole` di RF-09 (esportati da `project-view.service.ts`). "Adatti a me" si calcola in TypeScript dopo il filtro del DB, poi la pagina; il totale conta solo i ruoli adatti.
- **Candidati dalla scheda Ruoli**: `canApply` segue le regole del backend di RF-10 (non admin, non proprietario o membro, nessuna candidatura in attesa non scaduta, posti liberi) e apre `ApplyDialog` di RF-10. Dopo l'invio la card mostra "Candidatura inviata" (`applied`).
- **Link**: chiavi in italiano (`?scheda=ruoli&q=&competenze=&area=&livello=&adatti=1&pagina=`, Progetti: `stato`, `aperti=1`). Si leggono e si scrivono solo i filtri della scheda aperta: cambiando scheda resta il testo.
- **Interfaccia come i frame 02 e 03 del file Figma**: schede a "segmented control", barra di pillole orizzontale (la pillola attiva è scura con ✓; quelle con ▾ aprono un pannello con la scelta), bottone dei filtri accanto alla ricerca che apre tutti i filtri (dal basso su mobile, a destra su desktop). Progetti in griglia di miniature con "N ruoli aperti" e lo stato; ruoli in card con immagine del progetto, "Adatto a te", competenze "· min. livello", pallini dei posti e Candidati. Icone scaricate dal file Figma in `src/assets/icons/`; colori del design come variabili CSS `--nido-*` in `style.css`.
- Le foto dei progetti arrivano con i dati demo (seed); senza foto la miniatura mostra l'iniziale del titolo.
