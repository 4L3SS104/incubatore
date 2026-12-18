# RF-02 · Approvazione degli account da parte dell'admin

> **Passi del Gantt:** 3.2 (backend admin) · 4.4 (area admin) · **Pagine:** AD1 Dashboard, AD2 Utenti da approvare · **Wireframe:** `wireframe/chiaro/D3-admin-dashboard.png` (da esportare, vedi `wireframe/README.md`)

## Cosa chiede
L'admin vede gli account in attesa e li **approva** o **rifiuta**. L'utente viene avvisato dell'esito.

## Decisioni già prese
- Si approva **solo dopo la verifica dell'email** (`emailVerifiedAt` valorizzato). Il backend rifiuta l'approvazione di un account non verificato.
- Gli account non verificati stanno in una sezione a parte, senza tasto Approva (si possono solo rifiutare).
- Rifiuto con **motivo facoltativo**. Approvazione anche su più righe insieme.
- Esito comunicato **via email** (prima non può entrare) e con notifica `ACCOUNT_APPROVATO` / `ACCOUNT_RIFIUTATO`.
- Ogni azione va nel **log admin** (`admin_audit_logs`).

## Dati (Prisma)
`User.status`, `User.emailVerifiedAt`, `AdminAuditLog` (azioni `ACCOUNT_APPROVATO`, `ACCOUNT_RIFIUTATO`), `Notification`.

## Backend · passi
1. Creare `src/admin/` con `AdminModule`; tutte le rotte con `@Roles('ADMIN')` (guard dei ruoli creata in RF-04).
2. Creare un `AuditLogService` riusabile: `log(adminId, action, targetType, targetId, reason?)`.
3. `GET /api/admin/pending-users` — due liste: verificati (dal più vecchio) e non verificati.
4. `POST /api/admin/users/:id/approve` e `POST /api/admin/users/bulk-approve` `{ ids[] }` — solo se `IN_ATTESA` e verificato.
5. `POST /api/admin/users/:id/reject` `{ reason? }`.
6. `GET /api/admin/dashboard` — contatori: utenti da approvare, segnalazioni aperte, competenze proposte + ultime 10 righe del log.
7. Email di esito tramite `MailService` (RF-01).

## Frontend · passi
1. `layouts/AdminLayout.vue`: menu laterale con i contatori delle cose in attesa.
2. `pages/admin/DashboardPage.vue`: tre `Card` con contatore e link, `DataTable` ridotta col log.
3. `pages/admin/ApprovalsPage.vue`: `DataTable` con selezione multipla, `Toolbar` (Approva selezionati), `ReasonDialog` per il rifiuto (motivo facoltativo qui).

## Permessi
Solo `ADMIN`. Il controllo vero è nel backend; la guard del router serve solo all'esperienza d'uso.

## Test
- Unitario: approvare un non verificato → 409/400; approvare un `ATTIVO` → errore; l'azione scrive nel log.
- E2E: passo 2 del percorso principale (l'admin approva il nuovo studente).

## Fatto quando
- [x] Approva disattivato per chi non ha verificato l'email, e il backend lo blocca
- [x] L'utente approvato può fare login, il rifiutato vede il motivo al login
- [x] Email di esito su Mailpit
- [x] Ogni azione compare nel log admin

## Aggiornamento del 18/12/2026
Confronto con la consegna ufficiale: mancavano questi punti.
- **Notifica agli admin**: `NUOVA_REGISTRAZIONE` a tutti gli admin attivi, quando la persona verifica l'email (prima l'account non si può approvare). Il click porta a Utenti da approvare.
