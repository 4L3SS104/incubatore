# CLAUDE.md · istruzioni per lavorare su Nido

**Nido** è la piattaforma dell'Incubatore ITS: studenti e docenti si trovano per competenze e formano team attorno a progetti. Project Work di Laboratorio 5 (ITS INCOM), due sviluppatori, consegna **18/12/2026**. Licenza AGPL-3.0.

## Prima di scrivere codice, leggi
1. Il file del requisito su cui lavori: `docs/rf/RF-XX-*.md` (indice in `docs/rf/README.md`).
2. `docs/modello-dati-e-permessi.md`: entità, stati, **matrice dei permessi** (§5), **chi riceve quali notifiche** (§6).
3. `docs/mappa-pagine.md`: pagine, rotte, componenti PrimeVue, comportamento di ogni schermata.
4. Il wireframe della pagina in `docs/wireframe/notte/` (indice in `docs/wireframe/README.md`).
5. Gli ADR in `docs/adr/` se tocchi architettura, auth o file.

Se un documento e il codice non sono d'accordo, **chiedi** invece di scegliere da solo. Se una regola è segnata **[DA CONFERMARE]**, usa la proposta scritta e segnalalo nella PR.

## Stack
- Monorepo **pnpm** (Node 22): `apps/backend`, `apps/frontend`, `e2e`.
- Backend **NestJS** + **Prisma** + PostgreSQL 16, OpenAPI con `@nestjs/swagger`, WebSocket (Socket.IO) per la chat, test **Vitest**.
- Frontend **Vue 3** + Vite + TypeScript + **PrimeVue** (tema Aura) + Vue Router + Pinia + **vue-i18n**.
- E2E **Playwright** sul percorso: registrazione → approvazione → crea progetto → candidatura → accettazione.

## Comandi
```bash
pnpm install
docker compose up -d db          # solo il database
pnpm db:migrate                  # migrazioni Prisma (crea una nuova migrazione se cambi lo schema)
pnpm db:seed                     # admin + dati demo (idempotente)
pnpm dev                         # backend :3000 + frontend :5173
pnpm lint && pnpm typecheck && pnpm test && pnpm build   # come la CI: tutto deve passare prima della PR
docker compose up --build        # stack completo su :8080, API docs su /api/docs, email su :8025
```

## Regole del progetto (vincoli della consegna)
- **Solo RF-01…RF-16.** Niente funzioni extra finché i 16 requisiti non sono completi. La chat e il Reel sono extra.
- **ID UUID**, mai sequenziali. **Date** in `timestamptz`, esposte in **UTC ISO 8601**.
- **Ogni modifica allo schema = una migrazione Prisma** nel commit. Aggiorna anche `prisma/seed.ts` se servono dati demo.
- **Testi dell'interfaccia solo in `apps/frontend/src/i18n/it.json`**, mai scritti nei componenti. I testi delle notifiche non stanno nel DB (solo `type` + `payload`).
- **I permessi veri si controllano nel backend.** Le guard del router servono solo all'esperienza d'uso. Admin: `@Roles('ADMIN')`; azioni sul progetto: policy `ProjectAccess` (proprietario o membro attivo). Docente = stessi permessi dello Studente.
- **Motivazione obbligatoria** (validata nel backend) per: rimuovere un membro, uscire, passare la proprietà, eliminare un progetto, sospendere un account.
- **Niente cancellazioni vere** per cataloghi (`active`) e contenuti moderati (`hiddenAt`), progetti (`deletedAt`), membri (`leftAt`).
- Ogni azione dell'admin va in `admin_audit_logs`; ogni azione sul team in `project_logs`.
- File e immagini nel volume Docker tramite `StorageService`; nel DB solo il percorso relativo; controllo di tipo e peso con `storage/file-type.ts`.
- **OpenAPI**: ogni controller con `@ApiTags`, ogni rotta con `@ApiOperation` e le risposte; DTO con `class-validator`.
- **Grafica**: solo modalità notte. Colori, grandezze dei testi e raggi solo dalle variabili `--nido-*` di `apps/frontend/src/style.css` (scala dei testi `--nido-fs-2xs`…`--nido-fs-2xl`), mai valori scritti nei componenti; icone a un colore con `MaskIcon`. Lo controlla `design-system.spec.ts`.
- **Accessibilità**: label su ogni campo, il colore non è mai l'unica informazione (es. pallino di disponibilità con testo), uso da tastiera, `aria-live` dove il contenuto cambia da solo. **Responsive**: mobile prima (barra in basso), desktop con barra in alto.

## Struttura consigliata
- Backend: un modulo Nest per area in `apps/backend/src/<area>/` (`auth`, `mail`, `admin`, `catalog`, `profile`, `projects`, `requests`, `search`, `notifications`, `reports`, `chat`, `storage`). Logica nei service, controller sottili, DTO in `dto/`. Test accanto al file (`*.spec.ts`).
- Frontend: pagine in `src/pages/<area>/`, componenti riusabili in `src/components/` (`UserChip`, `AvailabilityDot`, `ProjectCard`, `SkillTag`, `StatusTag`, `ReasonDialog`), chiamate API in `src/api/`, stato in `src/stores/`.
- Nomi nel codice in **inglese**, rotte visibili e testi in **italiano**.

## Git
- Si lavora su un ramo partito da `develop`: `feat/rf-10-candidature`, `fix/…`, `docs/…`, `chore/…`.
- Commit in italiano con prefisso: `feat(rf-10): candidatura con messaggio`, `fix: …`, `docs: …`, `test: …`, `chore: …`.
- PR verso `develop`, revisione dell'altro sviluppatore, CI verde. `develop` → `main` solo per le versioni stabili.
- Non fare push diretti su `main` o `develop`.

## Uso dell'IA
Il README deve dichiarare l'uso dell'IA. Se Claude scrive una parte importante, scrivetelo nella descrizione della PR.
