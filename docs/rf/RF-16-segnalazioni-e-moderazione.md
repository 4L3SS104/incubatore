# RF-16 · Segnalazioni e moderazione

> **Passi del Gantt:** 3.5 · 4.4 · **Pagine:** modale "Segnala" (U3, U6, U11), AD6 Segnalazioni, AD7 Log admin · **Wireframe:** `D3-admin-dashboard.png`

## Cosa chiede
Gli utenti segnalano contenuti inappropriati; l'admin li gestisce.

## Decisioni già prese
- Si segnalano: **progetto**, **profilo**, **prova** di una competenza, **messaggio** della chat. Non il proprio contenuto. **Una segnalazione aperta per contenuto e persona.**
- Modale: motivo (lista) + dettagli facoltativi.
- Coda admin (AD6): contenuto con anteprima e link, chi ha segnalato, motivo, data, quante segnalazioni ha lo stesso contenuto. Lista a sinistra, dettaglio a destra.
- Azioni: **Archivia** · **Nascondi contenuto** (`hiddenAt`; per un profilo: **Nascondi profilo**, si vedono solo nome e "Profilo non disponibile") · **Sospendi autore** (motivazione, come RF-03) · **Ripristina**.
- Messaggi della chat: l'admin vede **solo il messaggio segnalato e i 5 precedenti**, mai la chat intera, e può scaricare l'allegato solo se segnalato.
- Ogni azione nel **log admin**. L'admin non può segnalare.

## Dati (Prisma)
`Report` (targetType, targetId, reporterId, reason, details, status), `hiddenAt` su `Project`, `SkillProof`, `Message`, `AdminAuditLog`.

> ⚠️ Allo schema attuale manca `User.profileHiddenAt` (deciso l'11/12). Va aggiunto con una migrazione; è nella patch `setup/docs-schema-ci.patch` nei file di progetto.

## Backend · passi
1. `src/reports/`: `POST /api/reports` `{ targetType, targetId, reason, details? }` con i controlli (non proprio, non doppia).
2. Admin: `GET /api/admin/reports?status=&targetType=` (raggruppate per contenuto con conteggio), `GET /api/admin/reports/:id` (anteprima del contenuto; per i messaggi + 5 precedenti).
3. `POST /api/admin/reports/:id/archive`, `…/hide-content`, `…/suspend-author` `{ reason }`, `…/restore`.
4. Applicare `hiddenAt`/`profileHiddenAt` in **tutte** le query pubbliche (feed, ricerca, profilo, chat): meglio un helper unico per i filtri.

## Frontend · passi
1. Componente `ReportDialog` riusato in dettaglio progetto, profilo, prova, messaggio.
2. `pages/admin/ReportsPage.vue`: `DataTable`/`Listbox` + pannello di dettaglio, `Tag`, azioni con `ReasonDialog`.
3. Banner "Nascosto dalla moderazione" per il proprietario; "Profilo non disponibile" sul profilo nascosto.

## Test
- Unitario: non si segnala il proprio contenuto; doppia segnalazione → 409; contenuto nascosto non compare nel feed e nella ricerca; l'admin vede solo 5 messaggi prima.

## Fatto quando
- [ ] Tutti e 4 i tipi segnalabili
- [ ] Nascondere e ripristinare funziona ovunque il contenuto compare
- [ ] Ogni azione dell'admin è nel log con il motivo
