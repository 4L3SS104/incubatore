# Sicurezza di Nido: misure adottate e prove di attacco

Project Work di Laboratorio 5, ITS INCOM · Testi & Russo · 18 dicembre 2026

## In breve

Nido contiene dati personali di studenti e docenti: nome, email della scuola, competenze, messaggi. Le protezioni sono nel backend, che controlla ogni richiesta, e nel server web, che limita quello che il browser può fare.

Il 18/12/2026 abbiamo provato 24 attacchi contro una copia locale dell'app. Cinque hanno funzionato sulla versione del mattino e non funzionano più su quella attuale: copertine aperte senza login, pagina dentro un altro sito, script iniettato nella pagina, ricerca delle email registrate tramite i tempi di risposta, versione del framework visibile. Gli altri erano già bloccati.

I punti ancora deboli sono nella sezione 4.

## 1. Misure adottate

### Accesso e sessioni

| Rischio | Misura |
|---|---|
| Password rubate dal database | salvate con argon2, mai in chiaro |
| Password indovinate per tentativi | al massimo 5 tentativi al minuto per IP ed email, poi errore 429 |
| Sapere chi è registrato | stessa risposta e tempi simili per email esistenti e inesistenti, nel login e nel recupero password |
| Furto della sessione con uno script | access token di 15 minuti solo in memoria; refresh token di 7 giorni in un cookie `httpOnly`, `Secure`, `SameSite=Strict`, che JavaScript non può leggere |
| Riuso di un cookie rubato | il refresh token cambia a ogni uso e nel database c'è solo il suo hash; se ne torna uno già usato, si chiudono tutte le sessioni della persona |
| Link di verifica o di reset riusati | valgono una volta sola, scadono, e nel database c'è solo l'hash |
| Account sospeso che continua a lavorare | stato e ruolo si rileggono dal database a ogni richiesta: la sospensione vale subito |

### Permessi

- Tutte le rotte chiedono il login, tranne quelle aperte in modo esplicito con `@Public()`: chi dimentica di proteggere una rotta nuova la trova chiusa, non aperta.
- Le rotte dell'admin vogliono il ruolo `ADMIN`. Le azioni su un progetto passano da una policy unica, `ProjectAccess`: proprietario, membro attivo o admin.
- Notifiche, richieste e chat si cercano sempre insieme all'utente che ha fatto l'accesso. Se sono di un altro, la risposta è 404: non si scopre nemmeno che esistono.
- I controlli nel frontend servono solo a non mostrare bottoni inutili. Nessun permesso dipende da loro.
- Gli ID sono UUID casuali, quindi non si possono indovinare contando.

### Dati in ingresso

| Rischio | Misura |
|---|---|
| SQL injection | Prisma separa sempre il testo della query dai valori, anche nelle poche query scritte a mano |
| Script salvati nei testi (XSS) | Vue scrive i testi come testo; nel progetto non si usa mai `v-html`; i link accettano solo `http` e `https` |
| Campi in più nella richiesta, come `role` | ogni richiesta ha un elenco di campi ammessi; con un campo in più viene rifiutata |
| File pericolosi | il tipo si riconosce dal contenuto, non dal nome; solo JPG, PNG e WebP fino a 5 MB; il nome su disco è un UUID |
| Richieste partite da un altro sito (CSRF) | cookie `SameSite=Strict` usato solo da `/api/auth`; le altre rotte vogliono un header che un altro sito non può aggiungere |

### Browser e server

- **Content-Security-Policy**: si eseguono solo gli script del sito.
- **Divieto di iframe**: nessun altro sito può mostrare Nido dentro una sua pagina.
- **HSTS, `nosniff`, Referrer-Policy, Permissions-Policy**: solo HTTPS, nessuna interpretazione dei file, nessun indirizzo passato ad altri siti, niente fotocamera o posizione.
- **Immagini con URL firmati**: avatar, copertine e prove si aprono solo con un indirizzo creato dall'API per chi ha fatto l'accesso, che scade dopo 1–2 giorni.
- **Database non esposto**: in produzione risponde solo nella rete interna di Docker.

### Dati personali e controllo

- Si chiedono solo i dati necessari. L'informativa si accetta alla registrazione.
- Eliminare un account cancella i dati della persona. Il nome e l'email restano nel registro delle azioni dell'admin.
- Ogni azione dell'admin finisce in un registro consultabile, con il motivo quando è obbligatorio.
- Password e chiavi stanno nel file `.env`, che non è nel repository. Quelle in `.env.example` sono solo per l'uso in locale.

## 2. Come abbiamo fatto le prove

Abbiamo avviato due versioni dell'app sullo stesso computer, ognuna con il suo database di dati demo:

- **Prima**: backend e configurazione nginx del commit `adab715`, cioè prima delle modifiche di sicurezza del 18/12.
- **Dopo**: la versione attuale, con il commit `c79c320`.

Le pagine del frontend erano quelle attuali in entrambi i casi. Gli attacchi all'API sono partiti da uno script, quelli al browser da Chromium guidato con Playwright. Non abbiamo attaccato la demo online.

Dove la colonna "Prima" dice *non provato*, il risultato vale solo per la versione attuale. Le protezioni già presenti non le abbiamo spente per vedere l'attacco riuscire: per quelle il confronto non c'è.

## 3. Risultati

### Attacchi riusciti prima e bloccati dopo

| Attacco | Prima | Dopo |
|---|---|---|
| Aprire la copertina di un progetto senza login, conoscendo solo l'ID | **immagine visibile** (200) | rifiutata (403 `IMAGE_LINK_INVALID`) |
| Mostrare la pagina di accesso di Nido dentro un altro sito | **pagina visibile** | riquadro vuoto |
| Aggiungere uno script alla pagina già aperta | **eseguito** | bloccato dalla Content-Security-Policy |
| Capire dai tempi del login se un'email è registrata | **107 ms** se esiste, **7 ms** se non esiste | 89 ms e 86 ms |
| Leggere il framework usato dal server | `X-Powered-By: Express` | header assente |

**Clickjacking.** Un sito falso mette la nostra pagina di accesso in un riquadro, per far cliccare o scrivere la vittima dove vuole lui.

| Prima | Dopo |
|---|---|
| ![Un sito falso mostra la pagina di accesso di Nido dentro un riquadro](immagini/sicurezza-iframe-prima.png) | ![Lo stesso sito falso con il riquadro vuoto](immagini/sicurezza-iframe-dopo.png) |

**Tempi di risposta.** Questo problema lo abbiamo trovato proprio con le prove. Il messaggio di errore era uguale, ma con un'email inesistente il server saltava il confronto della password, che è lento apposta. Bastava un cronometro per sapere chi è iscritto. Ora il confronto si fa sempre, se serve con un hash finto. Anche il recupero password rispondeva in 20 ms invece di 4, perché aspettava l'invio dell'email: ora non lo aspetta e la differenza è scesa a circa 2 ms. I valori sono mediane di 24 tentativi per il login e 6 per il recupero. Due test automatici controllano che la correzione resti.

### Attacchi già bloccati

| Attacco | Prima | Dopo |
|---|---|---|
| 30 password sbagliate di fila sullo stesso account | 5 provate, 25 respinte (429) | uguale |
| Studente che apre l'elenco utenti dell'admin | 403 | 403 |
| Studente che si assegna il ruolo `ADMIN` | 403 | 403 |
| Registrarsi con `role: ADMIN` e `status: ATTIVO` nella richiesta | 400 | 400 |
| Modificare il progetto di un altro | 403 | 403 |
| Eliminare il progetto di un altro | 403 | 403 |
| Segnare come letta la notifica di un altro | non provato | 404 |
| Leggere la chat di altre due persone | 404 | 404 |
| Scrivere nella chat di altre due persone | 404 | 404 |
| SQL injection nella ricerca: `' OR '1'='1` e `'; DROP TABLE users; --` | cercati come testo, 0 risultati | uguale |
| SQL injection nell'email del login | 400 | 400 |
| Script salvato nella biografia | non provato | mostrato come testo, non eseguito |
| Link `javascript:` in una prova | 400 | 400 |
| File HTML con nome `foto.png` | 400, tipo di file non ammesso | uguale |
| Immagine SVG con uno script dentro | 400, tipo di file non ammesso | uguale |
| Immagine da 6 MB | 413 | 413 |
| Token senza firma, firmato con un'altra chiave, o modificato con `role: ADMIN` | 401 in tutti e tre i casi | uguale |
| Cookie di sessione già usato | 401 e tutte le sessioni chiuse | uguale |
| Modulo inviato da un altro sito (CSRF) | il browser non manda il cookie, 401 | uguale |

### Test automatici

I controlli principali sono anche nei test che girano a ogni push: permessi per ruolo, azioni sui progetti altrui, riuso del refresh token, limite dei tentativi, tipo dei file, URL firmati, tempi del login. In tutto i test sono 748, 554 nel backend e 194 nel frontend, più quelli end-to-end.

## 4. Limiti noti

| Limite | Perché conta | Cosa si può fare |
|---|---|---|
| Il limite dei tentativi conta per IP ed email insieme | chi prova una password comune su tante email diverse non viene fermato | aggiungere un limite per solo IP |
| Il conteggio dei tentativi è in memoria | si azzera quando il backend riparte | salvarlo nel database o in Redis |
| Un URL di immagine copiato funziona senza login | vale finché non scade, da 1 a 2 giorni | durata più breve |
| La Content-Security-Policy permette gli stili inline | servono a PrimeVue; gli script inline restano bloccati | usare un nonce per gli stili |
| Nessuna verifica in due passaggi | chi ruba la password entra, anche in un account admin | codice temporaneo almeno per gli admin |
| `pnpm audit` segnala 3 vulnerabilità alte in pacchetti indiretti | `effect` e `deepmerge-ts` servono allo strumento a riga di comando di Prisma; `ws` arriva con il client della chat, ma il browser usa il suo WebSocket. Per quello che vediamo, una richiesta esterna non le raggiunge | aggiornare Prisma e Socket.IO quando escono le versioni corrette |
| La ricerca di segreti nella cronologia di Git è stata fatta a mano | uno strumento dedicato può trovare cose che a occhio sfuggono | aggiungere uno scanner alla CI |
| Le prove le abbiamo fatte noi | chi scrive il codice non vede tutti i suoi errori | far provare l'app a qualcuno esterno |
