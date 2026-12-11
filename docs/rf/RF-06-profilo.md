# RF-06 · Profilo con competenze

> **Passi del Gantt:** 3.3 (backend) · 4.2 (profilo, onboarding) · **Pagine:** U1 Onboarding, U6 Profilo a 3 schede, U7 Modifica profilo · **Wireframe:** `06-profilo-altra-persona.png`

## Cosa chiede
Ogni utente ha un profilo con dati base e **competenze del catalogo** con livello. Gli altri lo vedono.

## Decisioni già prese
- **Onboarding in 3 passi** al primo accesso (`onboardingDoneAt` vuoto): percorso di studio → aree in cui ti senti più forte → competenze suggerite dalle aree, con livello `BASE / INTERMEDIO / AVANZATO`. Facoltativo in fondo: disponibilità. **Saltabile**, si può rifare da Modifica profilo.
- Ogni competenza può avere **0–3 prove** (titolo, link, immagine facoltativa). Badge **"dimostrata"** se ha almeno una prova.
- Profilo a **3 schede**: **Competenze** (per area, con prove) · **Progetti** (in corso e conclusi, con il ruolo avuto) · **Proposte** (progetti creati e ancora aperti).
- Intestazione: avatar con pallino di disponibilità, nome, tag "Docente", percorso, bio, disponibilità per esteso.
- Sul profilo di un altro: **Invita nel progetto** (RF-11), **Messaggio** (chat), **Segnala** (RF-16).
- Profilo nascosto dalla moderazione: si vedono solo nome e "Profilo non disponibile".
- Admin: modifica solo Dati e Account [da confermare].
- Immagini (avatar, prove) nel **volume Docker** tramite `StorageService` (già in `src/storage/`); nel DB solo il percorso relativo.

## Dati (Prisma)
`User` (bio, avatarPath, studyPathId, onboardingDoneAt), `UserSkill`, `SkillProof`.

## Backend · passi
1. `src/profile/` (`ProfileModule`).
2. `GET /api/users/:id` — profilo pubblico (senza email per i non admin); `GET /api/me/profile`.
3. `PATCH /api/me/profile` (dati), `POST /api/me/avatar` (multipart, controllo tipo e peso con `file-type.ts`).
4. `PUT /api/me/skills` o `POST/PATCH/DELETE /api/me/skills/:skillId` (livello).
5. `POST/PATCH/DELETE /api/me/skills/:skillId/proofs/:id` — max 3 prove, immagine facoltativa.
6. `POST /api/me/onboarding` `{ studyPathId, areaIds, skills[], availability? }` → imposta `onboardingDoneAt`; `POST /api/me/onboarding/skip`.
7. `GET /api/users/:id/projects` (membro attuale/passato) e `GET /api/users/:id/proposals` (progetti propri aperti).
8. `GET /api/files/:path` con controllo dei permessi (o static per le immagini pubbliche ai loggati).

## Frontend · passi
1. `pages/profile/OnboardingPage.vue`: `Stepper`, `Select`, `SelectButton`, `AutoComplete`, link "Proponi competenza".
2. `pages/profile/ProfilePage.vue` (stessa pagina per `/profilo` e `/utenti/:id`): `Tabs`, `Accordion` per competenze e prove, `Image` con anteprima.
3. `pages/profile/ProfileEditPage.vue`: sezioni Dati · Competenze · Disponibilità · Account, **salvataggio per sezione**.
4. Componenti comuni: `UserChip`, `AvailabilityDot`, `SkillTag`, `ProjectCard`.

## Test
- Unitario: max 3 prove; competenza non a catalogo rifiutata; profilo nascosto non espone bio e competenze.

## Fatto quando
- [ ] Primo login → onboarding; "Salta" non lo ripropone al login successivo
- [ ] Badge "dimostrata" corretto
- [ ] Le 3 schede mostrano dati veri
- [ ] Upload di immagini con limiti di tipo e peso
