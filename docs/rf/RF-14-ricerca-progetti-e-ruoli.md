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
- [ ] Le due schede rispondono allo stesso testo cercato
- [ ] Candidarsi direttamente dalla scheda Ruoli funziona
- [ ] Link condivisibili con i filtri
