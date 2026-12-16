# Mini PC: installazione e aggiornamenti (guida per Claude)

Questo file è per la sessione di Claude Code **sul mini PC**. Obiettivo: Nido online in HTTPS, aggiornato a mano dopo ogni merge su `main`.
Situazione al 16/12/2026: Nido è online, il repository è pubblico e il runner di GitHub Actions è stato tolto. Consegna il **18/12**.

I motivi delle scelte e la manutenzione (backup, ripristino, problemi) sono in [`deploy.md`](deploy.md).

## Il quadro

- **Nido**: frontend Vue servito da nginx, backend NestJS, PostgreSQL 16. Tutto in Docker Compose (`docker-compose.yml`).
- **Mini PC**: Arch Linux, in casa, senza porte aperte sul router.
- **Tailscale Funnel** dà un indirizzo pubblico `https://<pc>.<tailnet>.ts.net`.
- **Aggiornamenti**: a mano, con `scripts/deploy.sh` (passo 6).

```
browser ──HTTPS──> Tailscale Funnel ──> 127.0.0.1:8080 (nginx) ──> backend ──> db
merge su main ──> CI verde ──> a mano sul mini PC: scripts/deploy.sh
```

## Regole

- **Controlla prima di agire.** Alcuni passi potrebbero essere già fatti: ogni passo ha un controllo.
- **Non installare un runner di GitHub Actions**: il repository è pubblico e chiunque potrebbe eseguire comandi su questo PC con una PR.
- **Chiedi conferma** prima di riavviare il PC, pubblicare il sito con Funnel e aggiornare la versione online.
- **Non mostrare segreti**: niente `cat .env`, password o token in chat. Le password le legge la persona aprendo il file.
- **Mai** `docker compose down -v`: cancella database e file caricati.
- **Non modificare il codice** in `~/incubatore`: bloccherebbe gli aggiornamenti. Le correzioni si fanno con una PR dal PC di sviluppo. Fanno eccezione `.env` e `docker-compose.override.yml`, ignorati da git.
- Comandi interattivi (`sudo` con password, `tailscale up`): li lancia la persona, anche da qui con `! comando`.

## Cosa serve dalla persona

- [ ] Account Tailscale
- [ ] Account Gmail per le email e la sua [password per le app](https://myaccount.google.com/apppasswords)
- [ ] Un telefono con i dati mobili per la prova finale

## Passo 1 · Pacchetti

```bash
sudo pacman -Syu --needed docker docker-compose docker-buildx tailscale git openssl curl
sudo systemctl enable --now docker.service tailscaled.service
sudo usermod -aG docker "$USER"
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
```

- Il gruppo `docker` vale quanto i permessi di root: serve per lanciare `scripts/deploy.sh` senza `sudo`.
- Se `pacman` ha aggiornato il kernel, Docker può non partire finché non si riavvia.
- Il gruppo vale dal login successivo: uscire e rientrare, poi riaprire Claude.

**Controllo:** `docker info` risponde senza `sudo`; `docker compose version` dà almeno 2.24.4 (serve per `!override`).

## Passo 2 · Indirizzo pubblico

```bash
sudo tailscale up                  # apre un link per accedere
sudo tailscale funnel --bg 8080    # la prima volta dà un link per abilitare Funnel e HTTPS
sudo tailscale funnel status
```

Prima controlla che la porta sia libera: `ss -ltn | grep ':8080 '` non deve mostrare nulla.

La persona apre la [console di Tailscale](https://login.tailscale.com/admin/machines) e sul mini PC sceglie **Disable key expiry**.

**Controllo:** `funnel status` mostra l'indirizzo `https://….ts.net`. Finché Nido è spento dà 502, è normale. Annota l'indirizzo.

## Passo 3 · Codice

```bash
git clone -b main https://github.com/4L3SS104/incubatore.git ~/incubatore
cd ~/incubatore
cat > docker-compose.override.yml <<'E'
services:
  frontend:
    ports: !override
      - '127.0.0.1:8080:80'
  mailpit:
    ports: !override
      - '127.0.0.1:8025:8025'
E
```

Tutti i comandi di questa guida usano `~/incubatore`. Se la cartella esiste già, **non cancellarla**: guarda `git status` e aggiornala con `git fetch && git checkout --detach origin/main`.

**Controllo:** `ls scripts/deploy.sh` trova il file.

## Passo 4 · Configurazione

**Solo se `.env` non esiste.** Se esiste non rigenerare le password: quella del database vale dalla prima creazione e cambiarla blocca il backend.

```bash
cd ~/incubatore
cp -n .env.example .env && chmod 600 .env

URL=https://INDIRIZZO-DEL-PASSO-2      # senza / finale
set_env() { sed -i "s|^$1=.*|$1=$2|" .env; }
set_env APP_URL "$URL"
set_env CORS_ORIGIN "$URL"
set_env TRUST_PROXY_HOPS 2
set_env JWT_ACCESS_SECRET "$(openssl rand -base64 48)"
set_env JWT_REFRESH_SECRET "$(openssl rand -base64 48)"
PG=$(openssl rand -hex 24)
set_env POSTGRES_PASSWORD "$PG"
set_env DATABASE_URL "postgresql://nido:$PG@db:5432/nido?schema=public"
unset PG
set_env SEED_ADMIN_PASSWORD "$(openssl rand -hex 8)"
set_env SEED_DEMO_PASSWORD "$(openssl rand -hex 8)"
```

Poi la persona apre `.env` con un editor e:

1. compila `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER`, `SMTP_PASSWORD` (16 caratteri, senza spazi) e `MAIL_FROM="Nido <stesso indirizzo di SMTP_USER>"`;
2. si segna le password di admin e demo, oppure le cambia adesso: dopo il primo avvio non si cambiano più da qui;
3. lascia `SEED_DEMO=true` per la demo con progetti e persone finte.

**Controllo:** questo comando non deve stampare nulla:

```bash
grep -nE 'cambiami|Admin123|Demo123|localhost:8080|INDIRIZZO' .env | cut -d= -f1
```

## Passo 5 · Primo avvio

```bash
cd ~/incubatore
./scripts/deploy.sh
```

Il primo avvio scarica e costruisce le immagini, quindi è il più lento. Alla fine stampa `Online: <commit>`.

**Controllo:** `docker compose ps` mostra 4 servizi attivi e `curl -fsS https://INDIRIZZO/api/health` risponde `"status":"ok"`.

## Passo 6 · Aggiornare

Dopo ogni PR `develop` → `main` unita, con la CI di `main` verde e con l'ok della persona:

```bash
cd ~/incubatore
git status --short          # non deve mostrare nulla
git fetch && git checkout --detach origin/main
./scripts/deploy.sh
```

Lo script salva il database, costruisce le immagini, riavvia e controlla che il sito risponda.

**Controllo:** stampa `Online: <commit>`, lo stesso commit di `git rev-parse --short origin/main`, e in `~/backup` c'è un nuovo file `nido-auto-*.dump`.

Il deploy automatico non c'è più: il motivo è in [`deploy.md`](deploy.md#perché-non-cè-il-deploy-automatico).

## Passo 7 · Prova finale

Dal telefono **con i dati mobili**, non dal Wi-Fi di casa:

- [ ] l'indirizzo si apre in HTTPS, senza avvisi
- [ ] il login funziona e resta attivo ricaricando la pagina
- [ ] "Password dimenticata" manda l'email e il link apre il sito pubblico. Serve un account con un'email vera: gli account demo hanno indirizzi finti
- [ ] nessun banner "Invalid PrimeUI License" in basso a destra

Poi, con l'ok della persona, `sudo reboot`. Dopo il riavvio, senza toccare nulla:

- [ ] il sito torna su
- [ ] `docker compose ps` mostra i 4 servizi attivi

## Quando hai finito

Riferisci alla persona: indirizzo pubblico, esito di ogni controllo, cosa non è stato provato. Ricordale di:

- dare agli esaminatori l'indirizzo e le password demo scelte al passo 4: quelle del README qui non valgono;
- non scrivere quelle password in un file del repository o in una PR: il repository è pubblico.

## Se qualcosa non va

| Problema | Cosa controllare |
|---|---|
| `permission denied` su Docker | gruppo `docker` non ancora attivo: uscire e rientrare. |
| 502 dall'indirizzo pubblico | `docker compose ps`, `docker compose logs --tail 50 backend` |
| `P1000` o password errata nei log del backend | `POSTGRES_PASSWORD` cambiata dopo la prima creazione: rimettere quella di prima |
| Il login non resta attivo | il sito va aperto in `https://`, non con l'IP |
| Le email non arrivano | `docker compose logs backend`, poi `SMTP_*`; dopo una modifica `docker compose up -d backend` |
| Aggiornamento fallito su `git checkout` | file modificati in `~/incubatore`: `git status` |
