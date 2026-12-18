# Requisiti funzionali RF-01…RF-16: un file per requisito

Ogni file dice **cosa chiede** il requisito, le **decisioni già prese**, i **passi** per backend e frontend, i **test** e quando è **fatto**.
Lo stato di ciascuno, con i limiti noti, è in [`../elenco-requisiti.md`](../elenco-requisiti.md).
Sono tutti **obbligatori**: conta farli completi e curati, non aggiungere funzioni (vedi `docs/idee-progetto.md`).

| RF | File | Passo Gantt (backend · frontend) | Pagine principali |
|---|---|---|---|
| 01 | [Registrazione](RF-01-registrazione.md) | 3.1 · 4.1 | Registrati, Verifica email |
| 02 | [Approvazione account](RF-02-approvazione-account.md) | 3.2 · 4.4 | Admin › Dashboard, Approvazioni |
| 03 | [Gestione utenti](RF-03-gestione-utenti.md) | 3.2 · 4.4 | Admin › Utenti, Domini, Log |
| 04 | [Login, logout, password](RF-04-login-logout-password.md) | 3.1 · 4.1 | Accedi, Password dimenticata |
| 05 | [Percorsi e catalogo competenze](RF-05-percorsi-e-catalogo-competenze.md) | 3.2 · 4.4 | Admin › Cataloghi |
| 06 | [Profilo](RF-06-profilo.md) | 3.3 · 4.2 | Onboarding, Profilo, Modifica profilo |
| 07 | [Disponibilità](RF-07-disponibilita.md) | 3.3 · 4.2 | Profilo, Home |
| 08 | [Creazione progetto](RF-08-creazione-progetto.md) | 3.4 · 4.2 | Home, Dettaglio, Nuovo progetto |
| 09 | [Ruoli ricercati](RF-09-ruoli-ricercati.md) | 3.4 · 4.2 | Nuovo progetto, Dettaglio |
| 10 | [Candidature](RF-10-candidature.md) | 3.4 · 4.3 | Dettaglio, Casella, Le mie richieste |
| 11 | [Inviti](RF-11-inviti.md) | 3.4 · 4.3 | Profilo, Casella, Le mie richieste |
| 12 | [Gestione membri](RF-12-gestione-membri.md) | 3.4 · 4.2 | Dettaglio › Team, Storico |
| 13 | [Ricerca persone](RF-13-ricerca-persone.md) | 3.5 · 4.3 | Esplora › Persone |
| 14 | [Ricerca progetti e ruoli](RF-14-ricerca-progetti-e-ruoli.md) | 3.5 · 4.3 | Esplora › Progetti, Ruoli |
| 15 | [Notifiche](RF-15-notifiche.md) | 3.5 · 4.3 | Casella, campanella |
| 16 | [Segnalazioni e moderazione](RF-16-segnalazioni-e-moderazione.md) | 3.5 · 4.4 | Segnala, Admin › Segnalazioni |
| — | [Extra: chat diretta](EXTRA-chat-diretta.md) | 3.6 · 4.4 | Chat, Conversazione |

## Ordine consigliato
I requisiti dipendono uno dall'altro. In due si può lavorare **in parallelo** sulle colonne:

| Fase | Persona A | Persona B | Serve prima |
|---|---|---|---|
| 1 | RF-04 login + guard dei ruoli (backend) | RF-01 registrazione + `MailModule` | schema e seed (passo 2.2) |
| 2 | RF-02, RF-03 area admin | RF-05 cataloghi | fase 1 |
| 3 | RF-06, RF-07 profilo e disponibilità | RF-08, RF-09 progetti e ruoli | fase 2 |
| 4 | RF-10, RF-11 candidature e inviti | RF-12 membri | fase 3 |
| 5 | RF-13, RF-14 ricerca | RF-15 notifiche, RF-16 moderazione | fase 4 (RF-15 si aggancia a tutti) |
| 6 | Test E2E, correzioni | Extra chat, se avanza tempo | tutto |

Il piano completo con i passi del Gantt è in [`../piano-di-lavoro.md`](../piano-di-lavoro.md).

## Come usare questi file con Claude
Aprite una sessione e scrivete per esempio: *"Implementa RF-10 seguendo `docs/rf/RF-10-candidature.md`, backend prima, con test"*. Claude legge anche `CLAUDE.md` e i documenti in `docs/`.
