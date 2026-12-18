# API di Nido

Copia della documentazione OpenAPI generata dal codice il 18/12/2026: 104 percorsi, 120 operazioni.

- **File completo**: [`openapi.json`](openapi.json), con parametri, corpi delle richieste, risposte e codici di errore. Si apre con [Swagger Editor](https://editor.swagger.io), Postman o Insomnia.
- **Versione interattiva**: `/api/docs` sull'app avviata (in locale http://localhost:8080/api/docs).

## Regole comuni

- Tutte le rotte sono sotto `/api`. Dati in JSON, immagini in `multipart/form-data`.
- Le rotte segnate **sì** nella colonna Login vogliono l'header `Authorization: Bearer <access token>`. Il token si ottiene con `POST /api/auth/login`, dura 15 minuti e si rinnova con `POST /api/auth/refresh`. `refresh` e `logout` usano il cookie della sessione, non l'header.
- Le rotte sotto `/api/admin` vogliono il ruolo `ADMIN`. Gli altri permessi sono in [`modello-dati-e-permessi.md`](../modello-dati-e-permessi.md), §5.
- Le immagini si aprono senza header, ma solo con l'URL firmato che l'API restituisce.
- ID in formato UUID. Date in UTC, ISO 8601.
- Gli errori hanno un `code` in inglese, usato dal frontend per scegliere il testo, e un `message` in italiano. Gli errori di validazione dei campi hanno solo `message`, con l'elenco dei problemi.

## Rotte per area

### Accesso e registrazione

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| POST | `/api/auth/register` | Registrazione con email della scuola (RF-01) | no |
| POST | `/api/auth/verify-email` | Verifica dell'email con il token del link (RF-01) | no |
| POST | `/api/auth/resend-verification` | Nuovo invio dell'email di verifica (RF-01) | no |
| POST | `/api/auth/login` | Login con email e password (RF-04) | no |
| POST | `/api/auth/refresh` | Nuovo access token dal cookie del refresh token, che viene ruotato (RF-04) | cookie |
| POST | `/api/auth/logout` | Logout: revoca il refresh token della sessione e cancella il cookie (RF-04) | cookie |
| GET | `/api/auth/me` | Utente loggato: ruolo, stato e onboarding (RF-04) | sì |
| POST | `/api/auth/change-password` | Cambio password: chiude le altre sessioni, questa resta aperta (RF-04) | sì |
| POST | `/api/auth/forgot-password` | Password dimenticata: manda il link per reimpostarla (RF-04) | no |
| POST | `/api/auth/reset-password` | Nuova password con il token del link (RF-04) | no |

### Profili, competenze e disponibilità

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/users/{id}` | Profilo di una persona (RF-06, RF-07) | sì |
| GET | `/api/users/{id}/projects` | Scheda Progetti: progetti di cui è o è stato membro, con il ruolo avuto | sì |
| GET | `/api/users/{id}/proposals` | Scheda Proposte: progetti creati dalla persona e ancora aperti | sì |
| GET | `/api/users/{id}/avatar` | Avatar (404 se manca o se il profilo è nascosto) | URL firmato |
| GET | `/api/proofs/{id}/image` | Immagine di una prova (404 se la prova o il profilo sono nascosti) | URL firmato |
| GET | `/api/me/profile` | Il mio profilo completo (anche se nascosto dalla moderazione) | sì |
| PATCH | `/api/me/profile` | Dati base: nome, cognome, bio, percorso di studio | sì |
| POST | `/api/me/avatar` | Carica l’avatar: JPG, PNG o WebP fino a 5 MB | sì |
| DELETE | `/api/me/avatar` | Toglie l’avatar | sì |
| PATCH | `/api/me/availability` | Disponibilità a semaforo (RF-07) | sì |
| POST | `/api/me/onboarding` | Completa l’onboarding: percorso, competenze con livello, disponibilità facoltativa | sì |
| POST | `/api/me/onboarding/skip` | Salta l’onboarding: non si ripropone ai login successivi | sì |
| PUT | `/api/me/skills/{skillId}` | Aggiunge una competenza del catalogo o ne cambia il livello | sì |
| DELETE | `/api/me/skills/{skillId}` | Toglie una competenza e le sue prove | sì |
| POST | `/api/me/skills/{skillId}/proofs` | Aggiunge una prova (titolo, link facoltativo): massimo 3 per competenza | sì |
| PATCH | `/api/me/proofs/{proofId}` | Modifica titolo o link di una mia prova | sì |
| DELETE | `/api/me/proofs/{proofId}` | Elimina una mia prova | sì |
| POST | `/api/me/proofs/{proofId}/image` | Immagine della prova: JPG, PNG o WebP fino a 5 MB | sì |
| DELETE | `/api/me/proofs/{proofId}/image` | Toglie l’immagine della prova | sì |

### Percorsi di studio e competenze

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/study-paths` | Percorsi di studio attivi (pubblica, serve alla registrazione) | no |
| GET | `/api/skill-areas` | Aree di competenza attive (RF-05) | sì |
| GET | `/api/skills` | Competenze del catalogo che si possono scegliere (RF-05) | sì |
| POST | `/api/skills/proposals` | Propone una competenza che non è nel catalogo (RF-05) | sì |

### Progetti, ruoli e membri

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| POST | `/api/projects` | Crea un progetto con i suoi ruoli (RF-08, RF-09) | sì |
| GET | `/api/projects/feed` | Feed della Home, dai più recenti (RF-08) | sì |
| GET | `/api/projects/{id}` | Dettaglio di un progetto con ruoli, team e permessi di chi guarda (RF-08) | sì |
| PATCH | `/api/projects/{id}` | Modifica titolo e descrizione (proprietario, non se CONCLUSO) | sì |
| DELETE | `/api/projects/{id}` | Elimina il progetto con motivazione obbligatoria (proprietario) | sì |
| POST | `/api/projects/{id}/image` | Carica o sostituisce la copertina: JPG, PNG o WebP fino a 5 MB (proprietario) | sì |
| DELETE | `/api/projects/{id}/image` | Toglie la copertina (proprietario, non se CONCLUSO) | sì |
| GET | `/api/projects/{id}/image` | Copertina del progetto | URL firmato |
| POST | `/api/projects/{id}/status` | Cambia lo stato: IDEA ↔ IN_CORSO → CONCLUSO o ABBANDONATO (proprietario) | sì |
| GET | `/api/projects/{id}/log` | Storico del progetto: chi, cosa, quando, perché (membri attivi, proprietario, admin) | sì |
| POST | `/api/projects/{id}/roles` | Aggiunge un ruolo (RF-09) | sì |
| PATCH | `/api/projects/{id}/roles/{roleId}` | Modifica titolo, descrizione, posti e competenze di un ruolo (RF-09) | sì |
| POST | `/api/projects/{id}/roles/{roleId}/close` | Chiude il ruolo a mano: candidature e inviti in attesa vengono annullati (RF-09) | sì |
| POST | `/api/projects/{id}/roles/{roleId}/reopen` | Riapre il ruolo, se ha posti liberi (RF-09) | sì |
| GET | `/api/projects/{id}/members` | Team del progetto: membri attivi ed ex membri con il ruolo avuto (RF-12) | sì |
| DELETE | `/api/projects/{id}/members/{userId}` | Rimuove un membro con motivazione (proprietario, RF-12) | sì |
| POST | `/api/projects/{id}/leave` | Esce dal team con motivazione (membro, non il proprietario, RF-12) | sì |
| POST | `/api/projects/{id}/transfer-ownership` | Passa la proprietà a un membro attivo, con motivazione (proprietario, RF-12) | sì |

### Candidature e inviti

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| POST | `/api/roles/{roleId}/applications` | Candidatura a un ruolo (RF-10) | sì |
| POST | `/api/applications/{id}/withdraw` | Il candidato ritira la candidatura (solo se in attesa) | sì |
| POST | `/api/applications/{id}/accept` | Il proprietario accetta: il candidato entra nel team | sì |
| POST | `/api/applications/{id}/reject` | Il proprietario rifiuta, con messaggio facoltativo | sì |
| GET | `/api/me/applications` | Le mie candidature inviate (M1 "Le mie richieste") | sì |
| GET | `/api/me/received-applications` | Candidature in attesa su tutti i miei progetti (Casella) | sì |
| GET | `/api/projects/{id}/applications` | Scheda Candidature del dettaglio: candidature e inviti inviati in attesa (solo il proprietario) | sì |
| POST | `/api/roles/{roleId}/invitations` | Il proprietario invita una persona su un ruolo (RF-11) | sì |
| POST | `/api/invitations/{id}/withdraw` | Il proprietario ritira un invito in attesa | sì |
| POST | `/api/invitations/{id}/accept` | L’invitato accetta: entra nel team | sì |
| POST | `/api/invitations/{id}/reject` | L’invitato rifiuta, con messaggio facoltativo | sì |
| GET | `/api/me/invitations/received` | Inviti ricevuti (Casella) | sì |
| GET | `/api/me/invitations/sent` | Inviti inviati (M1 "Le mie richieste") | sì |
| GET | `/api/me/projects/invitable` | I miei progetti con ruoli aperti, per la modale "Invita nel progetto" | sì |
| GET | `/api/me/requests/summary` | Quante richieste in attesa: inviate, ricevute, sui miei progetti | sì |

### Ricerca

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/search/people` | Ricerca persone per competenze, livello e disponibilità (RF-13) | sì |
| GET | `/api/search/projects` | Ricerca progetti (RF-14) | sì |
| GET | `/api/search/roles` | Ricerca ruoli aperti (RF-14) | sì |

### Notifiche

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/me/notifications` | Le mie notifiche, dalla più recente, a pagine; con il numero di non lette | sì |
| GET | `/api/me/notifications/unread-count` | Numero di notifiche non lette (contatore della campanella) | sì |
| POST | `/api/me/notifications/read-all` | Segna tutte le mie notifiche come lette | sì |
| POST | `/api/me/notifications/{id}/read` | Segna una notifica come letta | sì |

### Chat diretta (extra)

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/conversations` | Le mie chat con almeno un messaggio, dalla più recente, con i non letti | sì |
| POST | `/api/conversations` | Apre la chat con una persona (o quella che esiste già: una per coppia) | sì |
| GET | `/api/conversations/unread-count` | Quante chat hanno messaggi non letti (contatore sull'icona Chat) | sì |
| GET | `/api/conversations/{id}` | Una mia chat | sì |
| GET | `/api/conversations/{id}/messages` | Messaggi della chat: gli ultimi 30, i precedenti con il cursore | sì |
| POST | `/api/conversations/{id}/messages` | Invia un messaggio di testo (1–2000 caratteri); arriva in tempo reale con il WebSocket | sì |
| POST | `/api/conversations/{id}/read` | Segna la chat come letta fino a ora | sì |

### Segnalazioni

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| POST | `/api/reports` | Segnala un contenuto (RF-16) | sì |

### Admin: approvazioni, dashboard, moderazione

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/admin/reports` | Coda: una riga per contenuto segnalato, con quante segnalazioni ha (RF-16) | sì |
| GET | `/api/admin/reports/{id}` | Dettaglio: contenuto, autore e tutte le segnalazioni (RF-16) | sì |
| POST | `/api/admin/reports/{id}/archive` | Archivia le segnalazioni sul contenuto (motivo facoltativo) | sì |
| POST | `/api/admin/reports/{id}/hide` | Nasconde il contenuto (per un profilo: solo nome e "Profilo non disponibile") | sì |
| POST | `/api/admin/reports/{id}/suspend-author` | Sospende l'autore del contenuto (come RF-03) e chiude le segnalazioni | sì |
| POST | `/api/admin/reports/{id}/restore` | Ripristina un contenuto nascosto | sì |
| POST | `/api/admin/moderation/hide` | Nasconde un progetto, un profilo o una prova senza segnalazione (RF-16) | sì |
| POST | `/api/admin/moderation/restore` | Ripristina un progetto, un profilo o una prova nascosti (RF-16) | sì |

### Admin: utenti

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/admin/users` | Tutti gli utenti, con filtri per ruolo, stato e testo; paginazione lato server | sì |
| POST | `/api/admin/users` | Crea un account già attivo | sì |
| POST | `/api/admin/users/{id}/password-link` | Crea un link monouso per scegliere una nuova password (RF-04) | sì |
| DELETE | `/api/admin/users/{id}` | Elimina un account (motivazione obbligatoria, definitivo) | sì |
| PATCH | `/api/admin/users/{id}/role` | Cambia il ruolo (Studente, Docente, Admin) | sì |
| POST | `/api/admin/users/{id}/suspend` | Sospende un account attivo (motivazione obbligatoria) | sì |
| POST | `/api/admin/users/{id}/reactivate` | Riattiva un account sospeso | sì |

### Admin: creazione, eliminazione e link password

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/admin/dashboard` | Dashboard admin: contatori delle cose in attesa e ultime 10 azioni del log | sì |
| GET | `/api/admin/counts` | Contatori delle cose in attesa, per il menu admin | sì |
| GET | `/api/admin/pending-users` | Account in attesa di approvazione: verificati e non verificati, dal più vecchio | sì |
| POST | `/api/admin/users/bulk-approve` | Approva più account insieme | sì |
| POST | `/api/admin/users/{id}/approve` | Approva un account in attesa con l'email verificata; manda l'email di esito | sì |
| POST | `/api/admin/users/{id}/reject` | Rifiuta un account in attesa (motivo facoltativo); manda l'email di esito | sì |

### Admin: domini email

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/admin/domains` | Tutti i domini, attivi e non, con il numero di utenti registrati | sì |
| POST | `/api/admin/domains` | Aggiunge un dominio (attivo) | sì |
| PATCH | `/api/admin/domains/{id}` | Attiva o disattiva un dominio (mai cancellato) | sì |

### Admin: cataloghi

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/admin/study-paths` | Tutti i percorsi di studio, anche disattivati | sì |
| POST | `/api/admin/study-paths` | Aggiunge un percorso di studio | sì |
| PATCH | `/api/admin/study-paths/{id}` | Rinomina, disattiva o riattiva un percorso di studio | sì |
| GET | `/api/admin/skill-areas` | Tutte le aree di competenza, anche disattivate | sì |
| POST | `/api/admin/skill-areas` | Aggiunge un'area di competenza | sì |
| PATCH | `/api/admin/skill-areas/{id}` | Rinomina, disattiva o riattiva un'area | sì |
| GET | `/api/admin/skills` | Competenze con stato, area e chi le ha proposte (filtri facoltativi) | sì |
| POST | `/api/admin/skills` | Aggiunge una competenza, già approvata | sì |
| PATCH | `/api/admin/skills/{id}` | Rinomina, sposta di area, disattiva o riattiva una competenza approvata | sì |
| GET | `/api/admin/skills/proposals` | Competenze proposte in attesa, dalla più vecchia | sì |
| GET | `/api/admin/skills/proposals/count` | Numero di proposte in attesa (dashboard e menu admin) | sì |
| POST | `/api/admin/skills/{id}/approve` | Approva una proposta, anche cambiando nome o area; notifica a chi l'ha proposta | sì |
| POST | `/api/admin/skills/{id}/reject` | Rifiuta una proposta (motivo facoltativo); notifica a chi l'ha proposta | sì |

### Admin: registro delle azioni

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/admin/audit-log` | Azioni degli admin, dalla più recente: filtri per admin, azione e periodo | sì |

### Stato del servizio

| Metodo | Rotta | Cosa fa | Login |
|---|---|---|---|
| GET | `/api/health` | Controllo che backend e database siano attivi | no |

## Aggiornare la copia

Con l'app avviata:

```bash
curl -s http://localhost:8080/api/docs-json | python3 -m json.tool --no-ensure-ascii --indent 2 > docs/api/openapi.json
```

Le tabelle di questa pagina vengono da quel file: se cambia una rotta vanno aggiornate anche loro.
