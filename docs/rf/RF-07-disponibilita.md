# RF-07 · Disponibilità

> **Passi del Gantt:** 3.3 · 4.2 · **Pagine:** U6 Profilo, U7 Modifica profilo › Disponibilità, Home (colonna laterale e "Il tuo stato") · **Wireframe:** `01-home-feed.png` (riga "Il tuo stato"), `06-profilo-altra-persona.png`

## Cosa chiede
Ogni utente dichiara quanto è disponibile, e gli altri lo vedono (anche nella ricerca persone).

## Decisioni già prese
- Stato a **semaforo**: 🟢 `DISPONIBILE`, 🟡 `POCO_DISPONIBILE`, 🔴 `NON_DISPONIBILE`, ⚪ `DA_AGGIORNARE` (stato scaduto o mai impostato).
- **"Fino al"**: 1 settimana / 1 mese / data scelta. Alla scadenza torna **in automatico** a `DA_AGGIORNARE`.
- **Ore a settimana** e **per cosa** (`SCOLASTICI`, `PERSONALI`, `STARTUP`, più di uno).
- Pallino colorato su avatar, card e risultati, **sempre con testo** per l'accessibilità (non solo colore).
- Filtro per disponibilità nella ricerca persone (RF-13). Invito a una persona 🔴: **avviso, non blocco** (RF-11).

## Dati (Prisma)
`User.availability`, `availableUntil`, `availabilityHours`, `availabilityPurposes`.

## Backend · passi
1. `PATCH /api/me/availability` `{ availability, until, hoursPerWeek, purposes[] }` con validazione (data futura, ore 1–40).
2. Scadenza: calcolarla **in lettura** (se `availableUntil < now` → `DA_AGGIORNARE`) oppure un job giornaliero con `@nestjs/schedule`. Il calcolo in lettura è più semplice e sempre corretto: va bene anche il job per aggiornare il DB.
3. Esporre la disponibilità "effettiva" in tutti i DTO utente (`UserSummaryDto`).

## Frontend · passi
1. Componente `AvailabilityDot` (colore + testo nascosto per lettore di schermo).
2. Sezione Disponibilità in `ProfileEditPage.vue`: `SelectButton` (semaforo), scelta "fino al" (`SelectButton` + `DatePicker`), `InputNumber`, `CheckboxGroup`.
3. Riga "Il tuo stato · Cambia" in Home (mobile) e nella colonna laterale (desktop).

## Test
- Unitario: data scaduta → `DA_AGGIORNARE`; data nel passato rifiutata.

## Fatto quando
- [ ] Il pallino è uguale ovunque (profilo, card, ricerca, chat)
- [ ] Alla scadenza lo stato torna "da aggiornare" senza intervento
- [ ] Il colore non è l'unica informazione (testo accessibile)
