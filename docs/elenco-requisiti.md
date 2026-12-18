# Elenco dei requisiti, stato e limiti noti

Aggiornato al 18/12/2026. I requisiti sono quelli della consegna ufficiale (Modulo 22, Laboratorio 5).
Stato: **Fatto** = tutto quello che chiede la consegna; **Parziale** = manca una parte, scritta accanto; **Non fatto**.

## Requisiti funzionali

| Requisito | Cosa chiede la consegna | Stato | Limiti noti |
|---|---|---|---|
| [RF-01](rf/RF-01-registrazione.md) | registrazione con email e password, solo domini configurati dall'admin | Fatto | in più c'è la verifica dell'email con un link |
| [RF-02](rf/RF-02-approvazione-account.md) | account in attesa, notifica all'admin, approva o rifiuta | Fatto | la notifica arriva quando la persona verifica l'email, non prima: fino ad allora l'account non si può approvare |
| [RF-03](rf/RF-03-gestione-utenti.md) | l'admin crea, cambia ruolo, sospende, riattiva, elimina un utente | Fatto | l'eliminazione cancella i dati personali; progetti e messaggi restano con il nome "Utente eliminato". Il nome e l'email restano nel log admin |
| [RF-04](rf/RF-04-login-logout-password.md) | login, logout, cambio password, recupero con link monouso dell'admin | Fatto | in più c'è il recupero da soli, via email |
| [RF-05](rf/RF-05-percorsi-e-catalogo-competenze.md) | percorsi di studio e catalogo competenze per categorie | Fatto | le voci si disattivano, non si cancellano |
| [RF-06](rf/RF-06-profilo.md) | nome, foto, biografia, percorso e anno, competenze, link esterni | Fatto | al massimo 5 link e 3 prove per competenza |
| [RF-07](rf/RF-07-disponibilita.md) | disponibilità, tipo di contributo, per quanto tempo | Fatto | la ricerca persone filtra per disponibilità, non per tipo di contributo |
| [RF-08](rf/RF-08-creazione-progetto.md) | progetto con titolo, descrizione, stato (idea, in corso, concluso, abbandonato), team | Fatto | concluso e abbandonato sono definitivi |
| [RF-09](rf/RF-09-ruoli-ricercati.md) | ruoli ricercati con descrizione e competenze, da chiudere | Fatto | |
| [RF-10](rf/RF-10-candidature.md) | candidatura con messaggio, il proprietario accetta o rifiuta | Fatto | scade dopo 14 giorni |
| [RF-11](rf/RF-11-inviti.md) | invito diretto, la persona accetta o rifiuta | Fatto | l'invito è sempre per un ruolo aperto |
| [RF-12](rf/RF-12-gestione-membri.md) | uscita, rimozione, passaggio della proprietà | Fatto | il proprietario esce solo dopo aver passato la proprietà |
| [RF-13](rf/RF-13-ricerca-persone.md) | ricerca persone per nome, percorso, competenze, disponibilità | Fatto | |
| [RF-14](rf/RF-14-ricerca-progetti-e-ruoli.md) | ricerca progetti e ruoli per testo, stato, competenze | Fatto | senza filtro di stato non si vedono i progetti conclusi e abbandonati |
| [RF-15](rf/RF-15-notifiche.md) | notifiche interne, lette e non lette | Fatto | si aggiornano ogni 45 secondi, non in tempo reale |
| [RF-16](rf/RF-16-segnalazioni-e-moderazione.md) | segnalazione, nascondere o rimuovere, sospendere l'autore | Fatto | il contenuto si nasconde e si può ripristinare, non si cancella. I messaggi della chat (un extra) non si possono ancora segnalare |

## Requisiti non funzionali e vincoli

| Requisito | Cosa chiede la consegna | Stato | Limiti noti |
|---|---|---|---|
| RN-01 | autorizzazioni controllate dal server | Fatto | |
| RN-02 | hash delle password, sessioni, XSS, CSRF, injection, accesso a risorse altrui | Fatto | la CSP permette gli stili inline, che servono a PrimeVue. Un URL di immagine copiato si apre senza login finché non scade (da 1 a 2 giorni) |
| RN-03 | validazione degli input, limiti sui file, limite dei tentativi di login | Fatto | il conteggio dei tentativi è in memoria: si azzera al riavvio del backend |
| RN-04 | nessun segreto nel repository e nella cronologia | Fatto | controllo fatto a mano sui nomi dei segreti, senza uno scanner automatico. Le password nel README e in `.env.example` sono di esempio, solo per l'uso in locale |
| RN-05 | solo i dati necessari, informativa accettata alla registrazione | Fatto | il testo dell'informativa è nostro: prima dell'uso reale lo deve controllare la scuola. Agli account creati prima del 18/12/2026 l'accettazione si chiede solo quando reimpostano la password |
| RN-06 | registro consultabile delle azioni degli admin | Fatto | |
| RN-07 | interfaccia responsive | Fatto | |
| RN-08 | accessibilità | Parziale | provata da tastiera e su mobile, non con un lettore di schermo vero |
| RN-09 | italiano, testi separati dal codice | Fatto | c'è solo l'italiano |
| RN-10 | caricamento, errore, nessun risultato; liste paginate | Fatto | |
| RN-11 | avvio con un solo comando Docker Compose | Fatto | prima si copia `.env.example` in `.env` |
| RN-12 | migrazioni versionate | Fatto | |
| RN-13 | admin iniziale e dati dimostrativi | Fatto | |
| RN-14 | API documentata | Parziale | OpenAPI completa su `/api/docs`; manca una copia nella cartella `docs/` |
| RN-15 | test sulle regole e sulle autorizzazioni, un test end-to-end | Fatto | |
| RN-16 | CI con build, lint e test a ogni push | Fatto | |
| VP-01 | ID stabili e non indovinabili, dominio in configurazione | Fatto | |
| VP-02 | date in UTC, ISO 8601 | Fatto | |

## Altri limiti

- **Demo online**: gira su un solo mini PC a casa. Senza corrente o Wi-Fi non risponde.
- **Chat** (extra, non richiesta): solo testo. Mancano allegati, modifica ed eliminazione dei messaggi.
- **Materiali ancora da preparare**: documento tecnico sulla sicurezza, documento di progetto in PDF o DOCX, responsabile e dipendenze per ogni attività nel file Excel, ADR sulle scelte di design, presentazione.
