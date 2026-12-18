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
- [x] Primo login → onboarding; "Salta" non lo ripropone al login successivo
- [x] Badge "dimostrata" corretto
- [x] Le 3 schede mostrano dati veri
- [x] Upload di immagini con limiti di tipo e peso

## Scelte fatte nell'implementazione
- **Rotte**: `GET /api/users/:id` (+ `/projects`, `/proposals`) e `/api/me/…` (`profile`, `avatar`, `skills/:skillId`, `skills/:skillId/proofs`, `proofs/:proofId`, `proofs/:proofId/image`, `onboarding`, `onboarding/skip`, `availability`). Ogni modifica restituisce il profilo aggiornato.
- **Competenza**: `PUT /me/skills/:skillId {level}` aggiunge o cambia il livello. Una competenza nuova deve essere del catalogo (approvata, attiva, area attiva); una già nel profilo resta anche se poi viene disattivata. Toglierla cancella anche le prove e le loro immagini.
- **Onboarding**: le competenze scelte si **aggiungono** a quelle già nel profilo (o ne cambiano il livello), non le sostituiscono. Si salvano solo quelle delle aree scelte al passo 2. "Salta" imposta `onboardingDoneAt` come la fine dell'onboarding.
- **Badge "dimostrata"**: almeno una prova **visibile** (le prove nascoste dalla moderazione non contano e le vede solo l'admin).
- **Profilo nascosto** (RF-16): gli altri vedono solo nome e ruolo e "Profilo non disponibile"; `/projects` e `/proposals` rispondono 404; avatar e immagini delle prove non si scaricano. La persona stessa e l'admin lo vedono intero.
- **Account non attivi** (in attesa, rifiutati): 404 per tutti tranne l'admin. I sospesi restano visibili.
- **Email**: solo nel proprio profilo e per l'admin.
- **Immagini** (avatar e prove): JPG, PNG o WebP fino a 5 MB, tipo controllato dal contenuto (`storage/image-upload.ts`, condiviso con le copertine). Le rotte `GET /api/users/:id/avatar` e `GET /api/proofs/:id/image` non chiedono il token, perché `<img>` non lo manda: dal 18/12 chiedono un URL firmato.
- **Link delle prove**: solo `http://` o `https://` (niente `javascript:`), aperti con `rel="noopener noreferrer nofollow"`.
- **Admin**: modifica solo Dati (nome, cognome, bio, avatar) e Account; competenze, prove, onboarding e disponibilità sono `@Roles('STUDENTE','DOCENTE')`. **[DA CONFERMARE]**
- **Pulsanti Invita, Messaggio e Segnala** del profilo altrui arrivano con RF-11, la chat e RF-16.

## Aggiornamento del 18/12/2026
Confronto con la consegna ufficiale: mancavano questi punti.
- **Anno di corso** (`User.studyYear`, 1–3, facoltativo) e **link esterni** (`profile_links`: nome e indirizzo, al massimo 5, solo `http://` o `https://`). Si modificano da Dati e si vedono nell'intestazione del profilo.
- **Immagini**: servono gli URL firmati creati dall'API (`storage/signed-url.ts`). Senza firma, o scaduti, 403.
