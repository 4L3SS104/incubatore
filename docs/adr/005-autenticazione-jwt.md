# ADR-005: Autenticazione con JWT e refresh token ruotato

- **Stato:** Accettata
- **Data:** 2026-12-10

## Contesto
App chiusa: senza login si vedono solo accesso e registrazione. Registrazione solo con domini ammessi e approvazione dell'admin. L'admin deve poter sospendere un utente con effetto immediato.

## Decisione
| Token | Durata | Dove sta |
|---|---|---|
| Access (JWT: id, ruolo) | 15 minuti | memoria del frontend, header `Authorization: Bearer` |
| Refresh (casuale) | 7 giorni | cookie httpOnly, Secure, SameSite=Strict, path `/api/auth`; nel DB solo l'hash (HMAC-SHA256 con `JWT_REFRESH_SECRET`) |

- Il path del cookie è `/api/auth` (non solo `/api/auth/refresh`): anche il logout deve leggerlo per revocare il token nel DB. *(Corretto l'11/12 durante RF-04.)*
- Il refresh si **ruota** a ogni uso; un refresh già usato revoca tutte le sessioni dell'utente (furto).
- Password con **argon2**. Limite ai tentativi di login: 5 al minuto per IP + email (429 `TOO_MANY_ATTEMPTS`).
- Solo account `ATTIVO` possono entrare; la guard controlla anche lo stato, così la sospensione ha effetto subito.
- Verifica email e reset password con token monouso a scadenza (tabella `auth_tokens`); in demo le email arrivano in Mailpit.

## Alternative considerate
- **Sessioni lato server:** semplici, ma il WebSocket e l'API andrebbero legati alla stessa sessione; con il JWT il socket si autentica con lo stesso token.
- **Token in localStorage:** esposto a XSS. Scartato.

## Conseguenze
Alla ricarica della pagina il frontend chiama `/api/auth/refresh` prima della prima navigazione.
