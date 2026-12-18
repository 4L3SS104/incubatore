# Modello dati e permessi — bozza

**Nido** (progetto Incubatore ITS) · v5 (allineato alla consegna ufficiale) · 18 dicembre 2026
Base: `idee-progetto.md` (RF-01…RF-16, idee 1–6). Decisioni già prese: Prisma, PostgreSQL, monorepo, PrimeVue, immagini su volume Docker.

> Le scelte della v1 sono state riviste: l'esito di ognuna è in fondo (§7). Restano **[DA CONFERMARE]** solo i punti minori non ancora discussi.
>
> v3: aggiunta la **chat diretta** tra due persone, con **immagini e file** (decisa il 10/12; niente chat di team). Tabelle `conversations`, `conversation_participants`, `messages`, `message_attachments`, permessi in §5.6, notifiche in §6, esito in §7.
>
> v4 (11/12): confermati limiti allegati e contatore chat separato; candidature ricevute solo al proprietario; uscita di un membro notificata a tutti i membri; notifiche anche per candidature e inviti scaduti o annullati; profilo segnalato nascondibile (`users.profileHiddenAt`) o autore sospeso; approvazione solo dopo la verifica dell'email.

>
> v5 (18/12): stati del progetto come nella consegna (`IDEA`, `IN_CORSO`, `CONCLUSO`, `ABBANDONATO`); anno di corso e link esterni nel profilo; tipo di contributo nella disponibilità; informativa accettata alla registrazione; account creati ed eliminati dall'admin, con link per la password; notifica agli admin per i nuovi account; immagini solo con URL firmato.

---

## 1. Entità in breve

| Gruppo | Tabella | A cosa serve | RF |
|---|---|---|---|
| Utenti e auth | `users` | account, ruolo, stato, profilo, disponibilità a semaforo | 01–04, 06, 07 |
| | `allowed_email_domains` | domini email ammessi alla registrazione | 01, 03 |
| | `refresh_tokens` | refresh JWT (hash), rotazione e revoca | 04 |
| | `auth_tokens` | token monouso: verifica email, reset password | 01, 04 |
| Cataloghi | `study_paths` | percorsi di studio (si disattivano, mai cancellati) | 05 |
| | `skill_areas` | aree: design, frontend, backend, marketing… | 05 |
| | `skills` | competenze del catalogo, anche quelle **proposte** dagli utenti | 05 |
| Profilo | `user_skills` | competenza + livello di un utente | 06 |
| | `skill_proofs` | 0–3 prove per competenza (titolo, link, immagine) | 06 |
| | `profile_links` | link esterni del profilo (portfolio, GitHub…), al massimo 5 | 06 |
| Progetti | `projects` | progetto, stato (idea / in corso / concluso / abbandonato), eliminazione con motivazione | 08 |
| | `project_roles` | ruoli ricercati con **numero di posti** modificabile, aperto/chiuso | 09 |
| | `project_role_skills` | competenze richieste da un ruolo (per la ricerca) | 09, 14 |
| | `project_members` | membri attuali **e passati** (con il ruolo avuto) | 12 |
| | `project_logs` | log di ingresso, rimozione, uscita, passaggio proprietà, cambio stato, cambio posti, eliminazione, con motivazione | 12 |
| Incontri | `applications` | candidature a un ruolo | 10 |
| | `invitations` | inviti a un ruolo | 11 |
| Notifiche | `notifications` | campanella, tipo + dati per il testo i18n | 15 |
| Chat | `conversations` | conversazione **diretta** tra 2 persone (una sola per coppia) | — (idea 8) |
| | `conversation_participants` | chi è nella conversazione, fino a quando ha letto, silenziata | — |
| | `messages` | messaggi (testo e/o allegati; modificabili, cancellabili, nascondibili dalla moderazione) | 16 (segnalabili) |
| | `message_attachments` | immagini e file allegati a un messaggio (nel volume Docker) | — |
| Moderazione | `reports` | segnalazioni di progetti, profili, prove | 16 |
| | `admin_audit_logs` | chi (admin) ha fatto cosa, quando, perché | 02, 03, 05, 16 |

Regole generali (dai vincoli tecnici):
- Tutti gli ID sono **UUID** (`@default(uuid())`, si può passare a `uuid(7)` per ID ordinabili nel tempo).
- Tutte le date sono `timestamptz` e l'API le espone in **UTC ISO 8601**.
- Le immagini stanno nel volume Docker; nel DB si salva solo il **percorso relativo** (`avatarPath`, `imagePath`).
- I testi delle notifiche **non** stanno nel DB: si salva `type` + `payload` e il frontend compone il testo con vue-i18n (testi separati dal codice).
- Niente cancellazioni "vere" per i cataloghi (flag `active`) e per i contenuti moderati (`hiddenAt`).

---

## 2. Diagramma ER

Solo i campi principali; i campi completi sono nello schema Prisma (§3).

```mermaid
erDiagram
    USERS {
        uuid id PK
        string email UK
        enum role "STUDENTE | DOCENTE | ADMIN"
        enum status "IN_ATTESA | ATTIVO | RIFIUTATO | SOSPESO | ELIMINATO"
        timestamptz privacyAcceptedAt
        int studyYear
        uuid studyPathId FK
        enum availability "semaforo"
        timestamptz availableUntil
    }
    ALLOWED_EMAIL_DOMAINS {
        uuid id PK
        string domain UK
        bool active
    }
    REFRESH_TOKENS {
        uuid id PK
        uuid userId FK
        string tokenHash UK
        timestamptz revokedAt
    }
    AUTH_TOKENS {
        uuid id PK
        uuid userId FK
        enum type "VERIFICA_EMAIL | RESET_PASSWORD"
        timestamptz usedAt
    }
    STUDY_PATHS {
        uuid id PK
        string name UK
        bool active
    }
    SKILL_AREAS {
        uuid id PK
        string name UK
        bool active
    }
    SKILLS {
        uuid id PK
        string name UK
        uuid areaId FK
        enum status "PROPOSTA | APPROVATA | RIFIUTATA"
        uuid proposedById FK
    }
    USER_SKILLS {
        uuid id PK
        uuid userId FK
        uuid skillId FK
        enum level "BASE | INTERMEDIO | AVANZATO"
    }
    PROFILE_LINKS {
        uuid id PK
        uuid userId FK
        string label
        string url
    }
    SKILL_PROOFS {
        uuid id PK
        uuid userSkillId FK
        string title
        string url
        string imagePath
        timestamptz hiddenAt
    }
    PROJECTS {
        uuid id PK
        uuid ownerId FK
        string title
        enum status "IDEA | IN_CORSO | CONCLUSO | ABBANDONATO"
        timestamptz hiddenAt
        timestamptz deletedAt
        string deletionReason
    }
    PROJECT_ROLES {
        uuid id PK
        uuid projectId FK
        string title
        int seats "posti totali"
        enum status "APERTO | CHIUSO"
    }
    PROJECT_ROLE_SKILLS {
        uuid roleId PK,FK
        uuid skillId PK,FK
        enum minLevel
    }
    PROJECT_MEMBERS {
        uuid id PK
        uuid projectId FK
        uuid userId FK
        uuid roleId FK
        timestamptz joinedAt
        timestamptz leftAt
    }
    PROJECT_LOGS {
        uuid id PK
        uuid projectId FK
        enum action
        uuid actorId FK
        uuid targetUserId FK
        string reason
    }
    APPLICATIONS {
        uuid id PK
        uuid roleId FK
        uuid applicantId FK
        string message
        enum status
        timestamptz expiresAt
    }
    INVITATIONS {
        uuid id PK
        uuid roleId FK
        uuid inviterId FK
        uuid inviteeId FK
        string message
        enum status
        timestamptz expiresAt
    }
    NOTIFICATIONS {
        uuid id PK
        uuid recipientId FK
        enum type
        json payload
        timestamptz readAt
    }
    CONVERSATIONS {
        uuid id PK
        string directKey UK "idA_idB"
        timestamptz lastMessageAt
    }
    CONVERSATION_PARTICIPANTS {
        uuid conversationId PK
        uuid userId PK
        timestamptz lastReadAt
        timestamptz mutedAt
        timestamptz archivedAt
    }
    MESSAGES {
        uuid id PK
        uuid conversationId FK
        uuid senderId FK
        string body
        timestamptz editedAt
        timestamptz deletedAt
        timestamptz hiddenAt
    }
    MESSAGE_ATTACHMENTS {
        uuid id PK
        uuid messageId FK
        enum kind "IMMAGINE | FILE"
        string path
        string originalName
        string mimeType
        int sizeBytes
    }
    REPORTS {
        uuid id PK
        uuid reporterId FK
        enum targetType "PROGETTO | PROFILO | PROVA | MESSAGGIO"
        uuid projectId FK
        uuid reportedUserId FK
        uuid proofId FK
        uuid messageId FK
        enum status
        uuid handledById FK
    }
    ADMIN_AUDIT_LOGS {
        uuid id PK
        uuid adminId FK
        enum action
        string targetType
        uuid targetId
        string reason
    }

    STUDY_PATHS ||--o{ USERS : "percorso"
    USERS ||--o{ REFRESH_TOKENS : "ha"
    USERS ||--o{ AUTH_TOKENS : "ha"
    SKILL_AREAS ||--o{ SKILLS : "raggruppa"
    USERS |o--o{ SKILLS : "propone"
    USERS ||--o{ USER_SKILLS : "possiede"
    USERS ||--o{ PROFILE_LINKS : "ha (0-5)"
    SKILLS ||--o{ USER_SKILLS : "in"
    USER_SKILLS ||--o{ SKILL_PROOFS : "dimostrata da (0-3)"
    USERS ||--o{ PROJECTS : "proprietario"
    PROJECTS ||--|{ PROJECT_ROLES : "cerca"
    PROJECT_ROLES ||--o{ PROJECT_ROLE_SKILLS : "richiede"
    SKILLS ||--o{ PROJECT_ROLE_SKILLS : "in"
    PROJECTS ||--o{ PROJECT_MEMBERS : "team"
    USERS ||--o{ PROJECT_MEMBERS : "partecipa"
    PROJECT_ROLES |o--o{ PROJECT_MEMBERS : "ricoperto da"
    PROJECTS ||--o{ PROJECT_LOGS : "storico"
    USERS ||--o{ PROJECT_LOGS : "autore / destinatario"
    PROJECT_ROLES ||--o{ APPLICATIONS : "riceve"
    USERS ||--o{ APPLICATIONS : "si candida"
    PROJECT_ROLES ||--o{ INVITATIONS : "per"
    USERS ||--o{ INVITATIONS : "invita / è invitato"
    USERS ||--o{ NOTIFICATIONS : "riceve"
    USERS ||--o{ REPORTS : "segnala / è segnalato / gestisce"
    PROJECTS |o--o{ REPORTS : "segnalato"
    SKILL_PROOFS |o--o{ REPORTS : "segnalata"
    CONVERSATIONS ||--|{ CONVERSATION_PARTICIPANTS : "partecipanti"
    USERS ||--o{ CONVERSATION_PARTICIPANTS : "è in"
    CONVERSATIONS ||--o{ MESSAGES : "contiene"
    USERS ||--o{ MESSAGES : "scrive"
    MESSAGES ||--o{ MESSAGE_ATTACHMENTS : "allegati (0-5)"
    MESSAGES |o--o{ REPORTS : "segnalato"
    USERS ||--o{ ADMIN_AUDIT_LOGS : "admin"
```

**Note sulle relazioni**
- **Proprietario:** `projects.ownerId` dice chi comanda; il proprietario ha anche una riga in `project_members` (con `roleId` vuoto), così "membri del progetto" è una sola query. Il passaggio di proprietà cambia solo `ownerId` (il nuovo proprietario deve già essere membro).
- **Ruolo con più posti.** Ogni ruolo ha `seats` (es. "Programmatore", 2 posti). I posti occupati si contano dai membri attivi con quel `roleId`. Il proprietario può cambiare i posti in qualsiasi momento (es. da 2 a 3), ma non sotto i posti già occupati; ogni cambio va nel log. Quando i posti sono tutti occupati il ruolo passa da solo a `CHIUSO` e le richieste ancora in attesa diventano `ANNULLATA`; se si aumentano i posti o un membro esce o viene rimosso, il ruolo torna `APERTO` da solo.
- **Eliminazione del progetto.** Il proprietario può eliminarlo in qualsiasi stato con una **motivazione obbligatoria**. È un'eliminazione logica (`deletedAt` + `deletionReason`): il progetto sparisce da feed e profili, i membri ricevono una notifica con la motivazione, candidature e inviti in attesa diventano `ANNULLATA`, e l'admin continua a vedere progetto e log.
- **Storico membri:** chi esce o viene rimosso non viene cancellato: si valorizza `leftAt`. Così la scheda "Progetti" del profilo mostra anche i progetti passati con il ruolo avuto.
- **Disponibilità** dentro `users` (è 1:1). Un job giornaliero porta a `DA_AGGIORNARE` chi ha `availableUntil` passato.
- **Docente** è un valore di `role`, ma le guard trattano `STUDENTE` e `DOCENTE` allo stesso modo: solo `ADMIN` ha permessi diversi.
- **Vincoli che Prisma non scrive da solo** (da aggiungere a mano nella prima migrazione SQL):
  - un solo membro attivo per persona e progetto (`UNIQUE (project_id, user_id) WHERE left_at IS NULL`);
  - una sola candidatura `IN_ATTESA` per persona e ruolo; idem per gli inviti;
  - in `reports` è valorizzato uno solo tra `projectId`, `reportedUserId`, `proofId`, `messageId`, coerente con `targetType` (`CHECK`);
  - in `messages`: testo non vuoto **oppure** almeno un allegato (controllo nel service, Prisma non lo esprime);
  - in `conversation_participants`: esattamente 2 righe per conversazione (controllo nel service).
- **Chat diretta:** una sola conversazione per coppia di persone. `directKey` = i due `userId` in ordine alfabetico uniti da `_`, con indice unico: "scrivi a Luca" riapre sempre la stessa conversazione invece di crearne una nuova. Si crea al primo messaggio, non quando si apre la pagina.
- **Solo chat dirette:** niente chat di team (deciso il 10/12: i team si organizzano come preferiscono). Si scrive solo da persona a persona.
- **Allegati:** fino a 5 per messaggio. Immagini JPG, PNG, WebP fino a 5 MB (anteprima nella bolla, ingrandibile); file PDF, DOCX, XLSX, PPTX, ZIP, TXT fino a 10 MB (riga con icona, nome, peso e Scarica) ✅ confermati l'11/12. Stanno nel volume Docker come le altre immagini (`/uploads/chat/<conversationId>/…`), ma **non** in una cartella pubblica: si scaricano da `GET /attachments/:id`, che controlla che chi chiede sia uno dei due partecipanti (o l'admin su un messaggio segnalato). Controllo del tipo reale del file (magic number) e nome salvato come UUID, non quello originale.
- **Non letti:** si calcolano confrontando `messages.createdAt` con `conversation_participants.lastReadAt`, senza una riga per messaggio e persona.

---

## 3. Stati

```mermaid
stateDiagram-v2
    direction LR
    state "Account" as A {
        [*] --> IN_ATTESA : registrazione (dominio ammesso)
        IN_ATTESA --> ATTIVO : admin approva
        IN_ATTESA --> RIFIUTATO : admin rifiuta
        ATTIVO --> SOSPESO : admin sospende
        SOSPESO --> ATTIVO : admin riattiva
        [*] --> ATTIVO : creato da un admin
        ATTIVO --> ELIMINATO : admin elimina + motivazione
        SOSPESO --> ELIMINATO : admin elimina + motivazione
        IN_ATTESA --> ELIMINATO : admin elimina + motivazione
        RIFIUTATO --> ELIMINATO : admin elimina + motivazione
        ELIMINATO --> [*] : dati personali cancellati
    }
```

```mermaid
stateDiagram-v2
    direction LR
    [*] --> IDEA : creazione
    IDEA --> IN_CORSO : proprietario
    IN_CORSO --> IDEA : proprietario
    IDEA --> CONCLUSO : proprietario
    IN_CORSO --> CONCLUSO : proprietario
    IDEA --> ABBANDONATO : proprietario
    IN_CORSO --> ABBANDONATO : proprietario (o account del proprietario eliminato)
    CONCLUSO --> [*] : sola lettura, non si riapre
    ABBANDONATO --> [*] : sola lettura, non si riapre
```

```mermaid
stateDiagram-v2
    direction LR
    [*] --> IN_ATTESA
    IN_ATTESA --> ACCETTATA : chi riceve accetta
    IN_ATTESA --> RIFIUTATA : chi riceve rifiuta
    IN_ATTESA --> RITIRATA : chi ha inviato ritira
    IN_ATTESA --> SCADUTA : dopo 14 giorni
    IN_ATTESA --> ANNULLATA : posti esauriti, ruolo chiuso, progetto concluso, abbandonato o eliminato
```

Un progetto **eliminato** non ha uno stato suo: ha `deletedAt` valorizzato, e il proprietario può eliminarlo da qualsiasi stato con una motivazione. Candidature e inviti usano lo stesso ciclo (enum `RequestStatus`). Per la candidatura "chi riceve" è il proprietario; per l'invito è la persona invitata.

---

## 4. Schema Prisma

Copia di `apps/backend/prisma/schema.prisma` al 18/12/2026. Se non coincidono, vale il file.

```prisma
// Nido (Incubatore ITS). ID UUID, date in UTC (timestamptz).
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ─── Enum ─────────────────────────────────────────────

enum UserRole {
  STUDENTE
  DOCENTE // stessi permessi di STUDENTE: è solo un tag
  ADMIN
}

enum AccountStatus {
  IN_ATTESA
  ATTIVO
  RIFIUTATO
  SOSPESO
  ELIMINATO // da un admin: dati personali cancellati, resta solo la riga
}

enum Availability {
  DISPONIBILE // 🟢
  POCO_DISPONIBILE // 🟡
  NON_DISPONIBILE // 🔴
  DA_AGGIORNARE // stato scaduto
}

enum AvailabilityPurpose {
  SCOLASTICI
  PERSONALI
  STARTUP
}

// RF-07: che tipo di contributo offre la persona
enum ContributionType {
  SVILUPPO
  DESIGN
  CONTENUTI
  MARKETING
  ORGANIZZAZIONE
  CONSULENZA
}

enum SkillLevel {
  BASE
  INTERMEDIO
  AVANZATO
}

enum SkillStatus {
  PROPOSTA
  APPROVATA
  RIFIUTATA
}

enum ProjectStatus {
  IDEA
  IN_CORSO
  CONCLUSO // definitivo, sola lettura
  ABBANDONATO // definitivo, sola lettura
}

enum ProjectRoleStatus {
  APERTO
  CHIUSO
}

enum RequestStatus {
  IN_ATTESA
  ACCETTATA
  RIFIUTATA
  RITIRATA
  SCADUTA
  ANNULLATA // posti esauriti, ruolo chiuso, progetto concluso o eliminato
}

enum ProjectLogAction {
  INGRESSO
  RIMOZIONE
  USCITA
  PASSAGGIO_PROPRIETA
  CAMBIO_STATO
  POSTI_MODIFICATI
  ELIMINAZIONE
}

enum AuthTokenType {
  VERIFICA_EMAIL
  RESET_PASSWORD
}

enum NotificationType {
  CANDIDATURA_RICEVUTA
  CANDIDATURA_ACCETTATA
  CANDIDATURA_RIFIUTATA
  CANDIDATURA_SCADUTA
  CANDIDATURA_ANNULLATA
  INVITO_RICEVUTO
  INVITO_ACCETTATO
  INVITO_RIFIUTATO
  INVITO_SCADUTO
  INVITO_ANNULLATO
  MEMBRO_RIMOSSO
  MEMBRO_USCITO
  PROPRIETA_PASSATA
  STATO_PROGETTO_CAMBIATO
  PROGETTO_ELIMINATO
  ACCOUNT_APPROVATO
  ACCOUNT_RIFIUTATO
  COMPETENZA_APPROVATA
  COMPETENZA_RIFIUTATA
  NUOVA_REGISTRAZIONE // agli admin: account verificato, da approvare
}

enum ReportTarget {
  PROGETTO
  PROFILO
  PROVA
  MESSAGGIO
}

enum AttachmentKind {
  IMMAGINE
  FILE
}

enum ReportStatus {
  APERTA
  ARCHIVIATA
  CONTENUTO_NASCOSTO
  AUTORE_SOSPESO
}

enum AdminAction {
  ACCOUNT_APPROVATO
  ACCOUNT_RIFIUTATO
  RUOLO_CAMBIATO
  ACCOUNT_SOSPESO
  ACCOUNT_RIATTIVATO
  DOMINIO_MODIFICATO
  CATALOGO_MODIFICATO
  COMPETENZA_APPROVATA
  COMPETENZA_RIFIUTATA
  SEGNALAZIONE_GESTITA
  CONTENUTO_NASCOSTO
  CONTENUTO_RIPRISTINATO
  ACCOUNT_CREATO
  ACCOUNT_ELIMINATO
  LINK_PASSWORD_CREATO
}

// ─── Utenti e autenticazione ──────────────────────────

model User {
  id                String        @id @default(uuid()) @db.Uuid
  email             String        @unique
  passwordHash      String
  firstName         String
  lastName          String
  role              UserRole      @default(STUDENTE)
  status            AccountStatus @default(IN_ATTESA)
  statusReason      String? // motivo rifiuto/sospensione
  emailVerifiedAt   DateTime?     @db.Timestamptz(3)
  bio               String?
  avatarPath        String? // percorso nel volume Docker
  profileHiddenAt   DateTime?     @db.Timestamptz(3) // profilo nascosto dalla moderazione
  studyPathId       String?       @db.Uuid
  studyYear         Int? // anno di corso, 1–3
  onboardingDoneAt  DateTime?     @db.Timestamptz(3)
  privacyAcceptedAt DateTime?     @db.Timestamptz(3) // RN-05: informativa accettata (null: account creati dal seed o da un admin)

  // Disponibilità (RF-07), 1:1 → tenuta nella stessa tabella
  availability         Availability          @default(DA_AGGIORNARE)
  availableUntil       DateTime?             @db.Timestamptz(3)
  hoursPerWeek         Int?
  availabilityPurposes AvailabilityPurpose[]
  contributionTypes    ContributionType[]

  createdAt DateTime @default(now()) @db.Timestamptz(3)
  updatedAt DateTime @updatedAt @db.Timestamptz(3)

  studyPath       StudyPath?                @relation(fields: [studyPathId], references: [id])
  skills          UserSkill[]
  links           ProfileLink[]
  refreshTokens   RefreshToken[]
  authTokens      AuthToken[]
  ownedProjects   Project[]                 @relation("ProjectOwner")
  memberships     ProjectMember[]
  applications    Application[]
  invitesSent     Invitation[]              @relation("Inviter")
  invitesReceived Invitation[]              @relation("Invitee")
  logsAsActor     ProjectLog[]              @relation("LogActor")
  logsAsTarget    ProjectLog[]              @relation("LogTarget")
  notifications   Notification[]
  reportsMade     Report[]                  @relation("Reporter")
  reportsReceived Report[]                  @relation("ReportedUser")
  reportsHandled  Report[]                  @relation("ReportHandler")
  skillsProposed  Skill[]                   @relation("SkillProposer")
  adminActions    AdminAuditLog[]
  conversations   ConversationParticipant[]
  messagesSent    Message[]

  @@index([status])
  @@map("users")
}

model AllowedEmailDomain {
  id        String   @id @default(uuid()) @db.Uuid
  domain    String   @unique // es. "itsincom.it"
  active    Boolean  @default(true)
  createdAt DateTime @default(now()) @db.Timestamptz(3)

  @@map("allowed_email_domains")
}

model RefreshToken {
  id           String    @id @default(uuid()) @db.Uuid
  userId       String    @db.Uuid
  tokenHash    String    @unique
  expiresAt    DateTime  @db.Timestamptz(3)
  revokedAt    DateTime? @db.Timestamptz(3)
  replacedById String?   @db.Uuid // rotazione: riuso → revoca di tutto
  createdAt    DateTime  @default(now()) @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@map("refresh_tokens")
}

model AuthToken {
  id        String        @id @default(uuid()) @db.Uuid
  userId    String        @db.Uuid
  type      AuthTokenType
  tokenHash String        @unique
  expiresAt DateTime      @db.Timestamptz(3)
  usedAt    DateTime?     @db.Timestamptz(3)
  createdAt DateTime      @default(now()) @db.Timestamptz(3)

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, type])
  @@map("auth_tokens")
}

// ─── Cataloghi (RF-05) ────────────────────────────────

model StudyPath {
  id     String  @id @default(uuid()) @db.Uuid
  name   String  @unique
  active Boolean @default(true) // si disattiva, mai cancellare

  users User[]

  @@map("study_paths")
}

model SkillArea {
  id     String  @id @default(uuid()) @db.Uuid
  name   String  @unique // design, frontend, backend, marketing…
  active Boolean @default(true)

  skills Skill[]

  @@map("skill_areas")
}

model Skill {
  id           String      @id @default(uuid()) @db.Uuid
  name         String      @unique
  areaId       String      @db.Uuid
  status       SkillStatus @default(APPROVATA)
  active       Boolean     @default(true)
  proposedById String?     @db.Uuid // valorizzato se proposta da un utente
  reviewedAt   DateTime?   @db.Timestamptz(3)
  createdAt    DateTime    @default(now()) @db.Timestamptz(3)

  area       SkillArea          @relation(fields: [areaId], references: [id])
  proposedBy User?              @relation("SkillProposer", fields: [proposedById], references: [id])
  users      UserSkill[]
  roles      ProjectRoleSkill[]

  @@index([areaId])
  @@map("skills")
}

// ─── Profilo: competenze e prove (RF-06) ──────────────

model UserSkill {
  id      String     @id @default(uuid()) @db.Uuid
  userId  String     @db.Uuid
  skillId String     @db.Uuid
  level   SkillLevel

  user   User         @relation(fields: [userId], references: [id], onDelete: Cascade)
  skill  Skill        @relation(fields: [skillId], references: [id])
  proofs SkillProof[] // 0–3, controllo lato applicazione; ≥1 → badge "dimostrata"

  @@unique([userId, skillId])
  @@index([skillId, level])
  @@map("user_skills")
}

/// Link esterni del profilo (portfolio, GitHub…): al massimo 5, controllo lato applicazione.
model ProfileLink {
  id       String @id @default(uuid()) @db.Uuid
  userId   String @db.Uuid
  label    String
  url      String // solo http o https
  position Int // ordine scelto dalla persona

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@map("profile_links")
}

model SkillProof {
  id          String    @id @default(uuid()) @db.Uuid
  userSkillId String    @db.Uuid
  title       String
  url         String?
  imagePath   String?
  hiddenAt    DateTime? @db.Timestamptz(3) // moderazione
  createdAt   DateTime  @default(now()) @db.Timestamptz(3)

  userSkill UserSkill @relation(fields: [userSkillId], references: [id], onDelete: Cascade)
  reports   Report[]

  @@map("skill_proofs")
}

// ─── Progetti, ruoli, membri (RF-08, 09, 12) ──────────

model Project {
  id             String        @id @default(uuid()) @db.Uuid
  ownerId        String        @db.Uuid
  title          String
  description    String
  imagePath      String?
  status         ProjectStatus @default(IDEA)
  hiddenAt       DateTime?     @db.Timestamptz(3) // moderazione
  deletedAt      DateTime?     @db.Timestamptz(3) // eliminazione logica da parte del proprietario
  deletionReason String? // obbligatoria, comunicata ai membri
  concludedAt    DateTime?     @db.Timestamptz(3) // quando è diventato CONCLUSO o ABBANDONATO
  createdAt      DateTime      @default(now()) @db.Timestamptz(3)
  updatedAt      DateTime      @updatedAt @db.Timestamptz(3)

  owner   User            @relation("ProjectOwner", fields: [ownerId], references: [id])
  roles   ProjectRole[]
  members ProjectMember[]
  logs    ProjectLog[]
  reports Report[]

  @@index([status, createdAt])
  @@map("projects")
}

model ProjectRole {
  id          String            @id @default(uuid()) @db.Uuid
  projectId   String            @db.Uuid
  title       String // es. "Sviluppatore frontend"
  description String?
  seats       Int               @default(1) // posti totali, modificabili in corso d'opera (mai sotto i posti già occupati)
  status      ProjectRoleStatus @default(APERTO) // CHIUSO in automatico quando i posti sono tutti occupati
  createdAt   DateTime          @default(now()) @db.Timestamptz(3)

  project      Project            @relation(fields: [projectId], references: [id], onDelete: Cascade)
  skills       ProjectRoleSkill[]
  applications Application[]
  invitations  Invitation[]
  members      ProjectMember[]
  logs         ProjectLog[]

  @@index([projectId, status])
  @@map("project_roles")
}

model ProjectRoleSkill {
  roleId   String      @db.Uuid
  skillId  String      @db.Uuid
  minLevel SkillLevel?

  role  ProjectRole @relation(fields: [roleId], references: [id], onDelete: Cascade)
  skill Skill       @relation(fields: [skillId], references: [id])

  @@id([roleId, skillId])
  @@index([skillId])
  @@map("project_role_skills")
}

model ProjectMember {
  id        String    @id @default(uuid()) @db.Uuid
  projectId String    @db.Uuid
  userId    String    @db.Uuid
  roleId    String?   @db.Uuid // null per il proprietario fondatore
  joinedAt  DateTime  @default(now()) @db.Timestamptz(3)
  leftAt    DateTime? @db.Timestamptz(3) // null = membro attivo; storico per la scheda "Progetti"

  project Project      @relation(fields: [projectId], references: [id], onDelete: Cascade)
  user    User         @relation(fields: [userId], references: [id])
  role    ProjectRole? @relation(fields: [roleId], references: [id])

  // "un solo membro attivo per persona e progetto": indice unico parziale
  // (WHERE left_at IS NULL) da aggiungere a mano nella migrazione SQL
  @@index([projectId, leftAt])
  @@index([userId])
  @@map("project_members")
}

model ProjectLog {
  id           String           @id @default(uuid()) @db.Uuid
  projectId    String           @db.Uuid
  action       ProjectLogAction
  actorId      String           @db.Uuid
  targetUserId String?          @db.Uuid
  roleId       String?          @db.Uuid // ruolo coinvolto (POSTI_MODIFICATI, INGRESSO, RIMOZIONE, USCITA)
  reason       String? // obbligatoria (validazione) per RIMOZIONE, USCITA, PASSAGGIO_PROPRIETA, ELIMINAZIONE
  fromStatus   ProjectStatus?
  toStatus     ProjectStatus?
  oldSeats     Int?
  newSeats     Int?
  createdAt    DateTime         @default(now()) @db.Timestamptz(3)

  project    Project      @relation(fields: [projectId], references: [id], onDelete: Cascade)
  actor      User         @relation("LogActor", fields: [actorId], references: [id])
  targetUser User?        @relation("LogTarget", fields: [targetUserId], references: [id])
  role       ProjectRole? @relation(fields: [roleId], references: [id], onDelete: SetNull)

  @@index([projectId, createdAt])
  @@map("project_logs")
}

// ─── Candidature e inviti (RF-10, 11) ─────────────────

model Application {
  id              String        @id @default(uuid()) @db.Uuid
  roleId          String        @db.Uuid
  applicantId     String        @db.Uuid
  message         String
  status          RequestStatus @default(IN_ATTESA)
  responseMessage String?
  expiresAt       DateTime      @db.Timestamptz(3) // creazione + 14 giorni
  respondedAt     DateTime?     @db.Timestamptz(3)
  createdAt       DateTime      @default(now()) @db.Timestamptz(3)

  role      ProjectRole @relation(fields: [roleId], references: [id], onDelete: Cascade)
  applicant User        @relation(fields: [applicantId], references: [id])

  // una sola candidatura IN_ATTESA per persona e ruolo: indice unico parziale in migrazione
  @@index([applicantId, status])
  @@index([roleId, status])
  @@map("applications")
}

model Invitation {
  id              String        @id @default(uuid()) @db.Uuid
  roleId          String        @db.Uuid
  inviterId       String        @db.Uuid
  inviteeId       String        @db.Uuid
  message         String?
  status          RequestStatus @default(IN_ATTESA)
  responseMessage String?
  expiresAt       DateTime      @db.Timestamptz(3)
  respondedAt     DateTime?     @db.Timestamptz(3)
  createdAt       DateTime      @default(now()) @db.Timestamptz(3)

  role    ProjectRole @relation(fields: [roleId], references: [id], onDelete: Cascade)
  inviter User        @relation("Inviter", fields: [inviterId], references: [id])
  invitee User        @relation("Invitee", fields: [inviteeId], references: [id])

  // niente inviti doppi IN_ATTESA per persona e ruolo: indice unico parziale in migrazione
  @@index([inviteeId, status])
  @@index([inviterId, status])
  @@index([roleId, status])
  @@map("invitations")
}

// ─── Notifiche (RF-15) ────────────────────────────────

model Notification {
  id          String           @id @default(uuid()) @db.Uuid
  recipientId String           @db.Uuid
  type        NotificationType
  // dati per comporre il testo lato frontend con vue-i18n
  // es. { projectId, projectTitle, roleTitle, actorName, reason }
  payload     Json
  readAt      DateTime?        @db.Timestamptz(3)
  createdAt   DateTime         @default(now()) @db.Timestamptz(3)

  recipient User @relation(fields: [recipientId], references: [id], onDelete: Cascade)

  @@index([recipientId, readAt, createdAt])
  @@map("notifications")
}

// ─── Chat (idea 8) ────────────────────────────────────

model Conversation {
  id            String    @id @default(uuid()) @db.Uuid
  directKey     String    @unique // "<idMinore>_<idMaggiore>": una sola chat per coppia
  lastMessageAt DateTime? @db.Timestamptz(3) // per ordinare la lista chat
  createdAt     DateTime  @default(now()) @db.Timestamptz(3)

  participants ConversationParticipant[]
  messages     Message[]

  @@index([lastMessageAt])
  @@map("conversations")
}

model ConversationParticipant {
  conversationId String    @db.Uuid
  userId         String    @db.Uuid
  joinedAt       DateTime  @default(now()) @db.Timestamptz(3)
  lastReadAt     DateTime? @db.Timestamptz(3) // non letti = messaggi più recenti di questa data
  mutedAt        DateTime? @db.Timestamptz(3) // niente badge né notifiche push
  archivedAt     DateTime? @db.Timestamptz(3) // nascosta dalla lista finché non arriva un messaggio

  conversation Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  user         User         @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@id([conversationId, userId])
  @@index([userId])
  @@map("conversation_participants")
}

model Message {
  id             String    @id @default(uuid()) @db.Uuid
  conversationId String    @db.Uuid
  senderId       String    @db.Uuid
  body           String? // max 2000 caratteri; può mancare se ci sono allegati
  editedAt       DateTime? @db.Timestamptz(3)
  deletedAt      DateTime? @db.Timestamptz(3) // cancellato dall'autore: "Messaggio eliminato"
  hiddenAt       DateTime? @db.Timestamptz(3) // nascosto dalla moderazione
  createdAt      DateTime  @default(now()) @db.Timestamptz(3)

  conversation Conversation        @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  sender       User                @relation(fields: [senderId], references: [id])
  attachments  MessageAttachment[]
  reports      Report[]

  @@index([conversationId, createdAt])
  @@map("messages")
}

model MessageAttachment {
  id           String         @id @default(uuid()) @db.Uuid
  messageId    String         @db.Uuid
  kind         AttachmentKind
  path         String // percorso nel volume Docker, nome = UUID
  originalName String // nome mostrato e usato al download
  mimeType     String
  sizeBytes    Int
  width        Int? // solo immagini, per riservare lo spazio nella bolla
  height       Int?
  createdAt    DateTime       @default(now()) @db.Timestamptz(3)

  message Message @relation(fields: [messageId], references: [id], onDelete: Cascade)

  @@index([messageId])
  @@map("message_attachments")
}

// ─── Segnalazioni e moderazione (RF-16) ───────────────

model Report {
  id             String       @id @default(uuid()) @db.Uuid
  reporterId     String       @db.Uuid
  targetType     ReportTarget
  // uno solo dei tre è valorizzato, coerente con targetType (CHECK in migrazione)
  projectId      String?      @db.Uuid
  reportedUserId String?      @db.Uuid
  proofId        String?      @db.Uuid
  messageId      String?      @db.Uuid
  reason         String // codice del motivo scelto dalla lista (RF-16)
  details        String? // dettagli facoltativi, max 500 caratteri
  status         ReportStatus @default(APERTA)
  handledById    String?      @db.Uuid
  handledAt      DateTime?    @db.Timestamptz(3)
  resolutionNote String?
  createdAt      DateTime     @default(now()) @db.Timestamptz(3)

  reporter     User        @relation("Reporter", fields: [reporterId], references: [id])
  project      Project?    @relation(fields: [projectId], references: [id])
  reportedUser User?       @relation("ReportedUser", fields: [reportedUserId], references: [id])
  proof        SkillProof? @relation(fields: [proofId], references: [id], onDelete: Cascade)
  message      Message?    @relation(fields: [messageId], references: [id])
  handledBy    User?       @relation("ReportHandler", fields: [handledById], references: [id])

  @@index([status, createdAt])
  @@map("reports")
}

model AdminAuditLog {
  id         String      @id @default(uuid()) @db.Uuid
  adminId    String      @db.Uuid
  action     AdminAction
  targetType String // "user", "skill", "report", "project", "domain"…
  targetId   String      @db.Uuid
  reason     String?
  details    Json?
  createdAt  DateTime    @default(now()) @db.Timestamptz(3)

  admin User @relation(fields: [adminId], references: [id])

  @@index([targetType, targetId])
  @@index([createdAt])
  @@map("admin_audit_logs")
}
```

---

## 5. Matrice dei permessi

Legenda: ✅ sì · ❌ no · ⚠️ sì, con condizioni (vedi nota).
"Utente" = Studente o Docente con account `ATTIVO` (stessi permessi). Proprietario e Membro sono **relativi a un progetto**: un utente è proprietario dei suoi progetti e semplice utente per gli altri. Admin = Amministratore.
Un ospite (non loggato) può solo registrarsi, fare login, verificare l'email, recuperare la password e leggere l'informativa sulla privacy. Un account `IN_ATTESA`, `RIFIUTATO`, `SOSPESO` o `ELIMINATO` non può fare login.

### 5.1 Account e profilo

| Azione | Utente | Membro | Proprietario | Admin | Note |
|---|:-:|:-:|:-:|:-:|---|
| Modificare il proprio profilo, competenze, prove, disponibilità | ✅ | ✅ | ✅ | ⚠️ | Admin: solo dati base, niente competenze **[DA CONFERMARE]** |
| Rifare l'onboarding | ✅ | ✅ | ✅ | ❌ | |
| Proporre una nuova competenza al catalogo | ✅ | ✅ | ✅ | — | l'admin la aggiunge direttamente |
| Vedere i profili degli altri (3 schede, prove, disponibilità) | ✅ | ✅ | ✅ | ✅ | contenuti nascosti visibili solo all'admin; un profilo nascosto mostra solo nome e "Profilo non disponibile" |
| Cercare persone (competenza, livello, disponibilità, percorso) | ✅ | ✅ | ✅ | ✅ | |
| Vedere le proprie notifiche, segnarle come lette | ✅ | ✅ | ✅ | ✅ | solo le proprie |
| Segnalare un progetto, profilo o prova | ⚠️ | ⚠️ | ⚠️ | ❌ | non il proprio contenuto; una segnalazione aperta per contenuto e persona |

### 5.2 Progetti e ruoli

| Azione | Utente | Membro | Proprietario | Admin | Note |
|---|:-:|:-:|:-:|:-:|---|
| Vedere feed, dettaglio, ruoli e team di un progetto | ✅ | ✅ | ✅ | ✅ | i progetti nascosti dalla moderazione solo all'admin (e al proprietario, con avviso) |
| Creare un progetto | ✅ | ✅ | ✅ | ❌ | l'admin non partecipa ai progetti |
| Modificare titolo, descrizione, immagine | ❌ | ❌ | ⚠️ | ❌ | non se `CONCLUSO` |
| Cambiare stato (idea ↔ in corso → concluso o abbandonato) | ❌ | ❌ | ✅ | ❌ | `CONCLUSO` e `ABBANDONATO` sono definitivi, valgono le stesse regole; notifica ai membri, riga nel log |
| Aggiungere, modificare, chiudere, riaprire ruoli | ❌ | ❌ | ⚠️ | ❌ | non se `CONCLUSO` |
| Cambiare il numero di posti di un ruolo | ❌ | ❌ | ⚠️ | ❌ | non se `CONCLUSO`; mai sotto i posti occupati; riga nel log |
| Eliminare un progetto (**motivazione obbligatoria**) | ❌ | ❌ | ✅ | ❌ | in qualsiasi stato; notifica con motivazione a tutti i membri; eliminazione logica |
| Nascondere / ripristinare un progetto | ❌ | ❌ | ❌ | ✅ | da segnalazione o direttamente; va nel log admin |

### 5.3 Candidature e inviti

| Azione | Utente | Membro | Proprietario | Admin | Note |
|---|:-:|:-:|:-:|:-:|---|
| Candidarsi a un ruolo (con messaggio) | ⚠️ | ❌ | ❌ | ❌ | ruolo `APERTO` (con posti liberi), progetto non `CONCLUSO`, nessuna candidatura già in attesa per quel ruolo |
| Ritirare la propria candidatura | ✅ | — | — | ❌ | solo se `IN_ATTESA` |
| Vedere "Le mie candidature" / "Inviti inviati e ricevuti" | ✅ | ✅ | ✅ | ❌ | solo le proprie |
| Vedere le candidature ricevute dal progetto | ❌ | ❌ | ✅ | ❌ | solo il proprietario, membri esclusi ✅ |
| Accettare / rifiutare una candidatura | ❌ | ❌ | ✅ | ❌ | messaggio di risposta facoltativo |
| Invitare una persona su un ruolo (dal profilo) | ❌ | ❌ | ⚠️ | ❌ | ruolo `APERTO`; non chi è già membro; avviso (non blocco) se 🔴 |
| Ritirare un invito inviato | ❌ | ❌ | ✅ | ❌ | solo se `IN_ATTESA` |
| Accettare / rifiutare un invito ricevuto | ✅ | ✅ | ✅ | ❌ | solo l'invitato |

### 5.4 Membri e log

| Azione | Utente | Membro | Proprietario | Admin | Note |
|---|:-:|:-:|:-:|:-:|---|
| Rimuovere un membro (**motivazione obbligatoria**) | ❌ | ❌ | ✅ | ❌ | non se `CONCLUSO`; notifica al rimosso; il posto si libera e il ruolo torna `APERTO` da solo (se non serve più, il proprietario riduce i posti) |
| Uscire dal progetto (**motivazione obbligatoria**) | — | ✅ | ⚠️ | — | il proprietario deve prima passare la proprietà |
| Passare la proprietà a un membro (**motivazione obbligatoria**) | ❌ | ❌ | ✅ | ❌ | il destinatario deve essere membro attivo |
| Vedere il log del progetto (chi, cosa, quando, perché) | ❌ | ✅ | ✅ | ✅ | ex membri esclusi |

### 5.5 Area admin

| Azione | Utente | Membro | Proprietario | Admin |
|---|:-:|:-:|:-:|:-:|
| Dashboard con contatori (utenti, segnalazioni, competenze proposte) | ❌ | ❌ | ❌ | ✅ |
| Approvare / rifiutare account (motivo facoltativo) | ❌ | ❌ | ❌ | ✅ (approvazione solo con email verificata) |
| Cambiare ruolo (Studente ↔ Docente ↔ Admin), sospendere / riattivare | ❌ | ❌ | ❌ | ✅ |
| Creare un account già attivo (email di un dominio ammesso) | ❌ | ❌ | ❌ | ✅ |
| Creare un link monouso per la password di un account attivo (24 ore) | ❌ | ❌ | ❌ | ✅ |
| Eliminare un account (**motivazione obbligatoria**) | ❌ | ❌ | ❌ | ✅ |
| Gestire i domini email ammessi | ❌ | ❌ | ❌ | ✅ |
| Gestire percorsi, aree e competenze (aggiungi, modifica, disattiva) | ❌ | ❌ | ❌ | ✅ |
| Approvare / rifiutare competenze proposte | ❌ | ❌ | ❌ | ✅ |
| Gestire segnalazioni (archivia / nascondi contenuto o profilo / sospendi autore) | ❌ | ❌ | ❌ | ✅ |
| Vedere il log admin | ❌ | ❌ | ❌ | ✅ |

Un admin non può sospendere, declassare o eliminare sé stesso, e deve restare sempre almeno un admin attivo.

**Account eliminato:** nome, email, password, bio, foto, link, competenze, prove e notifiche si cancellano davvero. La riga resta con il nome "Utente eliminato", perché progetti, messaggi e storico degli altri la usano. I suoi progetti non finiti diventano `ABBANDONATO`; dai team degli altri esce e il posto si libera. Il log admin conserva nome, email e motivo.

**Immagini** (avatar, copertine, prove): si aprono solo con l'URL firmato che l'API mette nelle risposte a chi ha fatto l'accesso. Scade dopo 1–2 giorni.

**Approvazione e verifica email:** il tasto Approva è attivo solo se `emailVerifiedAt` è valorizzato; gli account con email non ancora verificata compaiono in una sezione a parte, solo da leggere (o rifiutare). Il backend rifiuta l'approvazione di un account non verificato.

**Profilo segnalato:** l'admin può archiviare la segnalazione, **nascondere il profilo** (`profileHiddenAt`: bio, avatar, competenze e prove non si vedono più, l'utente può ancora entrare e modificarlo) oppure **sospendere l'account**. Ogni azione va nel log admin.

### 5.6 Chat

| Azione | Utente | Membro | Proprietario | Admin | Note |
|---|:-:|:-:|:-:|:-:|---|
| Scrivere in privato a un'altra persona (chat diretta) | ✅ | ✅ | ✅ | ❌ | verso utenti `ATTIVO`, non admin; dal profilo, dalla card persona, da candidature e inviti |
| Inviare immagini e file | ✅ | ✅ | ✅ | ❌ | max 5 per messaggio; tipi e pesi in §2 |
| Scaricare un allegato | ⚠️ | ⚠️ | ⚠️ | ⚠️ | solo i due partecipanti; l'admin solo se il messaggio è segnalato |
| Modificare / eliminare un proprio messaggio | ✅ | ✅ | ✅ | ❌ | modifica entro 15 minuti **[DA CONFERMARE]**; l'eliminato mostra "Messaggio eliminato" |
| Silenziare / archiviare una conversazione | ✅ | ✅ | ✅ | — | solo per sé |
| Segnalare un messaggio | ⚠️ | ⚠️ | ⚠️ | ❌ | non i propri; finisce nella coda Segnalazioni |
| Leggere le conversazioni | ❌ | ❌ | ❌ | ⚠️ | l'admin vede **solo il messaggio segnalato** e i 5 precedenti per il contesto, mai le chat intere |
| Nascondere un messaggio | ❌ | ❌ | ❌ | ✅ | da segnalazione; va nel log admin |

Un utente sospeso non può più scrivere; i suoi messaggi restano visibili agli altri (con il nome) salvo quelli nascosti dalla moderazione. Limite anti-spam: max 30 messaggi al minuto per persona e max 10 nuove chat dirette al giorno **[DA CONFERMARE]**.

**Come si traduce nel backend (NestJS):** `@Roles('ADMIN')` per tutta l'area admin; per le azioni sul progetto una guard/policy `ProjectAccess` che carica il progetto e controlla `ownerId` o la riga attiva in `project_members`. Nessuna guard distingue Studente da Docente.

---

## 6. Notifiche: chi riceve cosa

| Evento | `type` | Destinatario |
|---|---|---|
| Nuova candidatura | `CANDIDATURA_RICEVUTA` | proprietario |
| Candidatura accettata / rifiutata | `CANDIDATURA_ACCETTATA` / `_RIFIUTATA` | candidato |
| Nuovo invito | `INVITO_RICEVUTO` | invitato |
| Invito accettato / rifiutato | `INVITO_ACCETTATO` / `_RIFIUTATO` | chi ha invitato |
| Rimozione dal progetto (con motivazione) | `MEMBRO_RIMOSSO` | membro rimosso |
| Uscita di un membro (con motivazione) | `MEMBRO_USCITO` | tutti i membri attivi, proprietario compreso |
| Passaggio di proprietà | `PROPRIETA_PASSATA` | nuovo proprietario e membri |
| Cambio di stato del progetto | `STATO_PROGETTO_CAMBIATO` | tutti i membri tranne il proprietario |
| Eliminazione del progetto (con motivazione) | `PROGETTO_ELIMINATO` | tutti i membri tranne il proprietario, e chi ha candidature o inviti in attesa |
| Candidatura scaduta / annullata | `CANDIDATURA_SCADUTA` / `_ANNULLATA` | candidato |
| Invito scaduto / annullato | `INVITO_SCADUTO` / `_ANNULLATO` | invitato e chi ha invitato |
| Nuovo account da approvare (email verificata) | `NUOVA_REGISTRAZIONE` | tutti gli admin attivi |
| Account approvato / rifiutato | `ACCOUNT_APPROVATO` / `_RIFIUTATO` | utente (anche via email, visto che prima dell'approvazione non può entrare) |
| Competenza proposta approvata / rifiutata | `COMPETENZA_APPROVATA` / `_RIFIUTATA` | chi l'ha proposta |

**Chat:** i messaggi **non** passano dalla campanella (la riempirebbero). Hanno un contatore a parte sull'icona Chat (numero di conversazioni con messaggi non letti) e si aggiornano in tempo reale. Nessuna notifica in campanella per la chat.

**Tempo reale:** WebSocket con il gateway di NestJS (`@nestjs/websockets` + Socket.IO), autenticato con lo stesso access token JWT; una "stanza" per conversazione. Gli allegati si caricano prima con `POST /attachments` (multipart) e poi si inviano con il messaggio. Se il WebSocket non è disponibile, il frontend ripiega su un aggiornamento ogni 10 secondi. I messaggi passano comunque dall'API REST (`POST /conversations/:id/messages`), il socket serve solo a ricevere. **[DA CONFERMARE]**

Candidature e inviti **scaduti o annullati** generano una notifica ✅ (confermato l'11/12). Per non riempire la campanella, quando un ruolo si riempie o il progetto viene eliminato e si annullano più richieste insieme, ogni persona riceve una sola notifica per quel ruolo.

---

## 7. Esito delle scelte

| # | Scelta | Esito |
|---|---|---|
| 1 | Un ruolo = un posto | ❌ **Cambiata:** ogni ruolo ha un numero di posti, modificabile in corso d'opera (es. da 2 a 3 programmatori) |
| 2 | L'admin non partecipa ai progetti, account separato | ✅ Confermata. L'admin è la **segreteria** (o chi gestisce la piattaforma per la scuola) |
| 3 | Docente come valore di `role` | ✅ Tenuta (non discussa, nessuna obiezione) |
| 4 | `CONCLUSO` definitivo | ✅ Confermata. Dal 18/12 vale anche per `ABBANDONATO` |
| 5 | Eliminazione solo se aperto e senza membri | ❌ **Cambiata:** il proprietario può eliminare in qualsiasi stato, con motivazione comunicata ai membri |
| 6 | Log visibile ai membri attivi e all'admin | ✅ Confermata |
| 7 | Scadenza 14 giorni anche per le candidature | ✅ Confermata |
| 8 | Niente approvazione delle prove | ✅ Va bene per ora, da rivedere |

**Decisi l'11/12:**
- ✅ Le candidature ricevute le vede solo il proprietario.
- ✅ L'uscita di un membro è notificata a **tutti** i membri.
- ✅ Candidature e inviti scaduti o annullati generano una notifica.
- ✅ Profilo segnalato: l'admin può **nasconderlo** o **sospendere l'account**.
- ✅ L'admin **non** può approvare un account prima che l'email sia verificata.

**Ancora aperti (minori):** modifica profilo dell'admin (solo dati base?), finestra di 15 minuti per modificare un messaggio, limiti anti-spam della chat.

**Chat (decisa il 10/12):**
- ✅ Solo **chat dirette** tra due persone; **niente chat di team**.
- ✅ **Immagini e file** già nella prima versione (niente vocali). Limiti: immagini 5 MB, file 10 MB, max 5 per messaggio ✅ (11/12).
- ✅ L'admin non chatta e legge solo i messaggi segnalati (più i 5 precedenti per il contesto).
- Tempo reale con WebSocket, ripiego su aggiornamento periodico. **[DA CONFERMARE]**
- ✅ Messaggi fuori dalla campanella, con un contatore proprio (11/12).
