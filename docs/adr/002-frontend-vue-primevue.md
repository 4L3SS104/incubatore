# ADR-002: Frontend con Vue 3 + Vite + PrimeVue

- **Stato:** Accettata
- **Data:** 2026-12-10

## Contesto
Serve una SPA responsive e accessibile, con tutti i testi in italiano separati dal codice, da costruire in pochi giorni.

## Decisione
- **Vue 3** (Composition API, `<script setup>`) con **TypeScript** e **Vite**.
- **PrimeVue 4** (tema Aura) come libreria di componenti: Dialog, DataTable, form e menu già accessibili (focus, tastiera, ARIA). Componenti nostri solo dove serve (es. card del feed, semaforo di disponibilità, logo).
- **Vue Router** con rotte in italiano e nomi in inglese; guard per ruoli in una funzione pura testata.
- **Pinia** per lo stato (sessione utente), **vue-i18n** per i testi (`src/i18n/it.json`).

## Alternative considerate
- **Vuetify:** completo ma più pesante e con uno stile Material più difficile da personalizzare.
- **PrimeVue 5** (usata fino al 15/12/2026): non è più MIT e senza una chiave di licenza mostra un banner nell'app. La chiave gratuita scade ogni 12 mesi e non è per gli istituti scolastici; una libreria proprietaria inoltre sta male in un progetto AGPL-3.0. PrimeVue 4 è MIT e ha gli stessi componenti che usiamo.
- **Tailwind + componenti fatti a mano:** più libertà, ma l'accessibilità di modali e tabelle sarebbe tutta da scrivere.

## Conseguenze
Le pagine si montano velocemente con i componenti PrimeVue. L'access token resta solo in memoria (store Pinia), mai in `localStorage`.
