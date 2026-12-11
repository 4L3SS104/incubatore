# RF-09 · Ruoli ricercati nel progetto

> **Passi del Gantt:** 3.4 · 4.2 · **Pagine:** U4 Crea/modifica, U3 Dettaglio › Panoramica, modale "Gestisci ruolo / posti" · **Wireframe:** `09-nuovo-progetto.png`, `05-dettaglio-progetto-visitatore.png`

## Cosa chiede
Il proprietario definisce i **ruoli** di cui ha bisogno, con le competenze richieste.

## Decisioni già prese
- Ogni ruolo ha: titolo, descrizione breve, **numero di posti** (non un ruolo = un posto), competenze richieste con **livello minimo**.
- Il numero di posti si può cambiare in corso d'opera, **mai sotto i posti occupati**; ogni cambio va nel log (`POSTI_MODIFICATI`).
- Stato del ruolo `APERTO` / `CHIUSO`. Quando i posti sono tutti occupati il ruolo si **chiude da solo** e le richieste in attesa su quel ruolo diventano `ANNULLATA` (una sola notifica per persona per quel ruolo). Se un membro esce o viene rimosso, il ruolo **torna `APERTO` da solo**.
- Il proprietario può chiudere e riaprire un ruolo a mano. Niente modifiche se il progetto è `CONCLUSO`.
- Badge sui post: "Programmatore 1/2 liberi", evidenziati quelli adatti a me.

## Dati (Prisma)
`ProjectRole` (seats, status), `ProjectRoleSkill` (skillId, minLevel), `ProjectMember.roleId`.

## Backend · passi
1. `POST /api/projects/:id/roles`, `PATCH /api/projects/:id/roles/:roleId` (titolo, descrizione, posti, competenze), `POST …/close`, `POST …/reopen`.
2. Un **servizio unico** `RoleSeatsService.recalculate(roleId)` chiamato dopo ogni ingresso/uscita/cambio posti: aggiorna lo stato e annulla le richieste se pieno. Tutto in transazione.
3. Esporre nei DTO: `seats`, `seatsTaken`, `seatsFree`, `matchesMe` (le mie competenze soddisfano i livelli minimi).

## Frontend · passi
1. Blocco ruolo nel form (`Fieldset`/`Panel`): `InputText`, `InputNumber` (con minimo = occupati in modifica e messaggio inline), `AutoComplete` competenze + `Select` livello.
2. Lista ruoli nella Panoramica con `ProgressBar`/`MeterGroup` per i posti e "Candidati per questo ruolo".
3. Modale "Gestisci ruolo / posti".

## Test
- Unitario: posti sotto gli occupati → 400; ultimo posto occupato → ruolo `CHIUSO` e richieste `ANNULLATA`; uscita di un membro → ruolo `APERTO`.

## Fatto quando
- [ ] Posti e stato del ruolo sempre coerenti (un solo punto che li calcola)
- [ ] Cambio posti visibile nello storico del progetto
- [ ] Badge "adatto a te" calcolato dal backend
