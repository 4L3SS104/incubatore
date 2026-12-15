# RF-05 · Percorsi di studio e catalogo delle competenze (admin)

> **Passi del Gantt:** 3.2 · 4.4 · **Pagine:** AD5 Cataloghi, U1 Onboarding (link "Proponi"), modale M2 "Proponi competenza"

## Cosa chiede
L'admin gestisce i **percorsi di studio**, le **aree** e le **competenze** del catalogo. Le competenze del profilo si scelgono **solo dal catalogo** (così la ricerca funziona).

## Decisioni già prese
- Aggiungi, modifica, **disattiva/riattiva** (flag `active`): **mai cancellare**.
- Gli utenti possono **proporre** una competenza (nome + area) → stato `PROPOSTA` → l'admin la **approva** (anche cambiando nome o area) o la **rifiuta**.
- Notifica a chi l'ha proposta: `COMPETENZA_APPROVATA` / `COMPETENZA_RIFIUTATA`.
- L'admin aggiunge direttamente (già `APPROVATA`).
- Tutto nel log admin (`CATALOGO_MODIFICATO`, `COMPETENZA_APPROVATA`, `COMPETENZA_RIFIUTATA`).

## Dati (Prisma)
`StudyPath`, `SkillArea`, `Skill` (`status`, `proposedById`, `active`).

## Backend · passi
1. `src/catalog/` con `CatalogModule`.
2. Lettura per tutti i loggati: `GET /api/study-paths`, `GET /api/skill-areas`, `GET /api/skills?areaId=&q=` (solo attive e approvate).
3. Proposta: `POST /api/skills/proposals` `{ name, areaId }` (utente, non admin). Evitare doppioni (nome normalizzato, case-insensitive).
4. Admin: CRUD su `/api/admin/study-paths`, `/api/admin/skill-areas`, `/api/admin/skills` (+ `PATCH … { active }`).
5. Admin: `GET /api/admin/skills/proposals`, `POST /api/admin/skills/:id/approve` `{ name?, areaId? }`, `POST /api/admin/skills/:id/reject`.
6. Il seed (`prisma/seed.ts`) crea già cataloghi iniziali: controllare che coprano i dati demo.

## Frontend · passi
1. `pages/admin/CatalogsPage.vue`: `Tabs` (Percorsi · Aree · Competenze · Proposte con `Badge`), `DataTable` con `editMode="row"`, `ToggleSwitch` per attivo.
2. Componente `ProposeSkillDialog` (nome + area), aperto da Onboarding e Modifica profilo.

## Test
- Unitario: competenza disattivata non compare nella ricerca; approvazione con cambio nome; doppione rifiutato.

## Fatto quando
- [x] Nessun endpoint cancella righe dei cataloghi
- [x] Proposta → approvazione → compare nel catalogo e chi l'ha proposta riceve la notifica
- [x] Contatore "Competenze proposte" in dashboard e nel menu admin
