# ADR-007: Design e interfaccia

- **Stato:** Accettata
- **Data:** 2026-12-18 (mette per iscritto scelte fatte tra il 10 e il 16/12/2026)

## Contesto
Studenti e docenti usano Nido soprattutto dal telefono, per guardare progetti e rispondere a una richiesta. La segreteria lavora dal computer, con elenchi lunghi. La consegna chiede un'interfaccia responsive, accessibile e in italiano. Siamo in due, con pochi giorni: ogni variante in più va disegnata, scritta e provata.

## Decisione
- **Mobile prima.** Ogni pagina è disegnata prima a 375 px. Sul telefono la navigazione è una barra in basso con cinque voci, come nelle app che gli studenti usano già: Home, Esplora, Nuovo, Chat, Profilo. Sul desktop la barra è in alto. L'area admin ha un menu laterale e tabelle.
- **Solo modalità notte.** Nel Figma ci sono la versione chiara e quella notte; nell'app abbiamo realizzato solo la seconda.
- **Un solo posto per lo stile.** Colori, grandezze dei testi (sette), raggi e anello del focus sono variabili `--nido-*` in `style.css`. Il tema di PrimeVue (`theme.ts`) ripete gli stessi valori.
- **Un test fa da guardia.** `design-system.spec.ts` fa fallire la CI se un componente contiene un colore o una grandezza di testo scritti a mano.
- **Ogni colore ha un significato.** Corallo per le azioni principali, viola per posti e ruoli aperti, verde, giallo e rosso per gli stati. Il colore non è mai l'unica informazione: accanto c'è sempre un testo, un'icona o un segno.
- **Font Inter ospitato nell'app**, senza chiamate a Google Fonts: funziona con la nostra Content-Security-Policy e non manda dati a terzi.
- **Componenti PrimeVue per finestre, tabelle e campi**, perché gestiscono già focus e tastiera ([ADR-002](002-frontend-vue-primevue.md)). Componenti nostri dove il design è particolare: card del progetto, semaforo della disponibilità, barra dei posti, logo.
- **Motivo prima della conferma.** Le azioni che toccano altre persone (rimuovere un membro, eliminare un progetto, sospendere un account) aprono sempre la stessa finestra, `ReasonDialog`, che chiede il motivo.

## Alternative considerate
- **Versione chiara e versione notte insieme:** più comoda per chi legge male sullo scuro, ma ogni pagina andava controllata due volte.
- **Colori e grandezze scritti nei singoli componenti:** più veloce all'inizio, poi le pagine diventano diverse tra loro.
- **Casella nella barra in basso:** era la prima idea. Con la chat la voce è passata a Chat, e la Casella si apre dalla campanella.

## Conseguenze
- Cambiare un colore o la scala dei testi vuol dire modificare `style.css` e `theme.ts`, non i singoli componenti. Aggiungere la versione chiara vuol dire dare un secondo valore alle variabili.
- Chi preferisce il tema chiaro per ora non può averlo.
- Il contrasto dei testi sui fondi scuri va da 4,6:1 a 16:1, sopra il minimo WCAG AA di 4,5:1. **Fa eccezione il testo bianco sui bottoni corallo, 3,1:1**: basta per i testi grandi, non per quelli normali. Per correggerlo serve un corallo più scuro o un testo scuro sui bottoni.
- Non abbiamo provato l'app con un lettore di schermo vero.
