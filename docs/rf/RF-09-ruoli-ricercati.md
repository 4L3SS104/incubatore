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
- [x] Posti e stato del ruolo sempre coerenti (un solo punto che li calcola)
- [x] Cambio posti visibile nello storico del progetto
- [x] Badge "adatto a te" calcolato dal backend

## Scelte fatte nell'implementazione
- **`RoleSeatsService.recalculate(tx, roleId, { reopenIfFree, actorId })`** è il punto unico. Va chiamato nella stessa transazione dopo ogni ingresso (RF-10/11, quando si accetta) e ogni uscita o rimozione (RF-12, con `reopenIfFree: true`). Esportato da `ProjectsModule` insieme a `ProjectAccess`.
- **Riapertura automatica solo se il ruolo era chiuso perché pieno.** Se il proprietario l'ha chiuso a mano con posti liberi, aumentare i posti non lo riapre: si usa "Riapri".
- **`RoleSeatsService.cancelPending`**: richieste in attesa → `ANNULLATA`, con `cause` nel payload (`ROLE_FULL`, `ROLE_CLOSED`, `PROJECT_CONCLUDED`, `PROJECT_DELETED`); una sola notifica per persona e ruolo.
- **Storico**: aggiunta la colonna `project_logs.roleId` (migrazione `ruolo_nel_log_progetto`) per sapere di quale ruolo sono cambiati i posti. Serve anche a RF-12 per ingressi e uscite.
- **"Adatto a te"**: tutte le competenze del ruolo al livello minimo o sopra (minimo vuoto = qualsiasi livello). Un ruolo senza competenze richieste non è "adatto" a nessuno in particolare; per membri e admin è sempre `false`.
- **Un ruolo già pubblicato non si rimuove** dal form di modifica: si chiude dal dettaglio (finestra "Gestisci"). Nel form si rimuovono solo i ruoli nuovi.
