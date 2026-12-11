# RF-08 · Creazione e gestione del progetto

> **Passi del Gantt:** 3.4 (backend) · 4.2 (feed, dettaglio) · **Pagine:** U2 Home, U3 Dettaglio progetto, U4 Crea/modifica · **Wireframe:** `01-home-feed.png`, `05-dettaglio-progetto-visitatore.png`, `09-nuovo-progetto.png`, `D1-home-desktop.png`, `D2-dettaglio-progetto-desktop-candidature.png`

## Cosa chiede
Un utente crea un progetto (titolo, descrizione, immagine) e ne gestisce il ciclo di vita. I progetti si vedono nel feed.

## Decisioni già prese
- Crea **Studente o Docente**, **non l'admin**. Chi crea è il **proprietario**.
- **Un solo form** (non un wizard) con titolo, descrizione, immagine di copertina e ruoli (RF-09). Serve **almeno un ruolo** per pubblicare.
- Stati: `APERTO` → `IN_LAVORAZIONE` (↔ `APERTO`) → `CONCLUSO` (**definitivo, sola lettura**).
- **Eliminazione** in qualsiasi stato con **motivazione obbligatoria**, logica (`deletedAt`), notifica `PROGETTO_ELIMINATO` ai membri e a chi ha richieste in attesa; le richieste in attesa diventano `ANNULLATA`.
- Cambio di stato → notifica `STATO_PROGETTO_CAMBIATO` ai membri + riga in `project_logs`. Passare a `CONCLUSO` annulla candidature e inviti in attesa.
- **Home = feed solo per data**, card grandi, **scroll infinito** 10 alla volta (paginazione a **cursore** sulla data). Niente like, commenti, follower, storie.
- Dettaglio a schede: Panoramica · Team · Candidature (solo proprietario) · Storico (membri, proprietario, admin).
- Progetto nascosto dalla moderazione: lo vede solo l'admin e il proprietario (con banner).

## Dati (Prisma)
`Project` (status, imagePath, ownerId, deletedAt, hiddenAt), `ProjectLog`, `ProjectMember` (il proprietario è anche membro? decidere e scriverlo nell'OpenAPI).

## Backend · passi
1. `src/projects/` (`ProjectsModule`), guard/policy **`ProjectAccess`** che carica il progetto e controlla `ownerId` o la riga attiva in `project_members`.
2. `POST /api/projects` (con ruoli nello stesso body, transazione Prisma).
3. `GET /api/projects/feed?cursor=&limit=10` (ordinati per `createdAt desc`, esclusi eliminati e nascosti tranne admin).
4. `GET /api/projects/:id` — dettaglio con ruoli, posti occupati, e cosa può fare chi guarda (`permissions: { canEdit, canApply… }`).
5. `PATCH /api/projects/:id` (non se `CONCLUSO`), `POST /api/projects/:id/image`.
6. `POST /api/projects/:id/status` `{ status }` con regole di transizione.
7. `DELETE /api/projects/:id` `{ reason }` (eliminazione logica).
8. `GET /api/projects/:id/log` (membri attivi, proprietario, admin).

## Frontend · passi
1. `pages/home/HomePage.vue`: `ProjectCard` grande, `IntersectionObserver` su una sentinella, `Skeleton`, annuncio "Caricati altri 10 progetti" per il lettore di schermo; colonna laterale su desktop.
2. `pages/projects/ProjectFormPage.vue`: form unico, `FileUpload` base, blocchi per ruolo; azioni fisse in basso su mobile.
3. `pages/projects/ProjectDetailPage.vue`: `Tabs`, pulsanti diversi per chi guarda, `SplitButton` Cambia stato, `ReasonDialog` per eliminare, `Timeline` per lo storico.

## Test
- Unitario: transizioni di stato valide/non valide; `CONCLUSO` non modificabile; eliminazione senza motivo → 400; l'admin non può creare.
- E2E: passo 3 del percorso principale (crea progetto).

## Fatto quando
- [ ] Feed con scroll infinito e paginazione a cursore
- [ ] Pulsanti del dettaglio corretti per visitatore, membro, proprietario, admin
- [ ] `CONCLUSO` = sola lettura (banner) e redirect dalla pagina di modifica
- [ ] Eliminazione con motivo notificata e registrata nel log
