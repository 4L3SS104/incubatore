# Mini PC: cosa resta da fare (guida per Claude)

Questo file è per la sessione di Claude Code **sul mini PC**. Obiettivo: Nido online in HTTPS e aggiornato da solo a ogni merge su `main`.
Situazione al 15/12/2026. Prova del deploy prevista il **16/12**, consegna il **18/12**.

I motivi delle scelte e la manutenzione (backup, ripristino, problemi) sono in [`deploy.md`](deploy.md).

## Il quadro

- **Nido**: frontend Vue servito da nginx, backend NestJS, PostgreSQL 16. Tutto in Docker Compose (`docker-compose.yml`).
- **Mini PC**: Arch Linux, in casa, senza porte aperte sul router.
- **Tailscale Funnel** dà un indirizzo pubblico `https://<pc>.<tailnet>.ts.net`.
- **CD**: il job `deploy` di `.github/workflows/ci.yml` gira su un runner di GitHub Actions installato sul mini PC e lancia `scripts/deploy.sh`.

```
browser ──HTTPS──> Tailscale Funnel ──> 127.0.0.1:8080 (nginx) ──> backend ──> db
push su main ──> CI verde ──> runner sul mini PC ──> scripts/deploy.sh
```

**Già pronto e provato su un altro PC:** stack Docker, `scripts/deploy.sh` (backup, build, avvio, controllo), ripristino del backup.
**Mai provato:** tutto ciò che è specifico di questo PC, cioè Arch, Tailscale Funnel, runner e job di deploy.

## Regole

- **Controlla prima di agire.** Alcuni passi potrebbero essere già fatti: ogni passo ha un controllo.
- **Chiedi conferma** prima di riavviare il PC, pubblicare il sito con Funnel e accendere la CD.
- **Non mostrare segreti**: niente `cat .env`, password o token in chat. Le password le legge la persona aprendo il file.
- **Mai** `docker compose down -v`: cancella database e file caricati.
- **Non modificare il codice** in `~/incubatore`: bloccherebbe gli aggiornamenti. Le correzioni si fanno con una PR dal PC di sviluppo. Fanno eccezione `.env` e `docker-compose.override.yml`, ignorati da git.
- Comandi interattivi (`sudo` con password, `gh auth login`, `tailscale up`): li lancia la persona, anche da qui con `! comando`.

## Cosa serve dalla persona

- [ ] Account GitHub con permessi di admin su `4L3SS104/incubatore`
- [ ] Account Tailscale
- [ ] Account Gmail per le email e la sua [password per le app](https://myaccount.google.com/apppasswords)
- [ ] Un telefono con i dati mobili per la prova finale

## Passo 0 · Il codice su `main` è pronto?

```bash
gh auth status || echo "serve: gh auth login"
gh api "repos/4L3SS104/incubatore/contents/scripts/deploy.sh?ref=main" -q .path
```

- Risponde `scripts/deploy.sh`: si può fare tutto.
- Errore 404: `main` è ancora vecchio. Fai i passi 1 e 2, poi fermati. Dal PC di sviluppo vanno unite la PR della CD e quella di PrimeVue 4 (#24) in `develop`, e poi `develop` in `main`.

Se `gh` non c'è ancora, parti dal passo 1.

## Passo 1 · Pacchetti

```bash
sudo pacman -Syu --needed docker docker-compose docker-buildx tailscale git github-cli openssl curl icu krb5
sudo systemctl enable --now docker.service tailscaled.service
sudo usermod -aG docker "$USER"
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
```

- Il gruppo `docker` vale quanto i permessi di root: serve al runner per fare i deploy.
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
gh repo clone 4L3SS104/incubatore ~/incubatore -- -b main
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

La cartella deve essere proprio `~/incubatore`: la CD la cerca lì. Se esiste già, **non cancellarla**: guarda `git status` e aggiornala con `git fetch && git checkout --detach origin/main`.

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

## Passo 6 · Accendere la CD

Prima verifica che il runner non ci sia già: `gh api repos/4L3SS104/incubatore/actions/runners -q '.runners[] | .name + " " + .status'`.

Il repository deve restare **privato**: con un repository pubblico chiunque potrebbe eseguire comandi su questo PC con una PR.

```bash
gh repo view 4L3SS104/incubatore --json visibility -q .visibility     # deve dire PRIVATE

mkdir -p ~/actions-runner && cd ~/actions-runner
read -r RUNNER_URL RUNNER_SHA < <(gh api repos/4L3SS104/incubatore/actions/runners/downloads \
  -q '.[] | select(.os=="linux" and .architecture=="x64") | .download_url + " " + .sha256_checksum')
curl -fL -o runner.tar.gz "$RUNNER_URL"
echo "$RUNNER_SHA  runner.tar.gz" | sha256sum -c && tar xzf runner.tar.gz

./config.sh --unattended --url https://github.com/4L3SS104/incubatore --labels nido-prod \
  --token "$(gh api -X POST repos/4L3SS104/incubatore/actions/runners/registration-token -q .token)"
sudo ./svc.sh install "$USER"
sudo ./svc.sh start
```

Su un processore ARM usa `architecture=="arm64"` (`uname -m` dice `aarch64`).

Se `config.sh` segnala dipendenze mancanti, **non** usare `installdependencies.sh`: non supporta Arch. Installa con `pacman` ciò che manca (di solito `icu`, `krb5`, `openssl`, `zlib`).

Quando il runner risulta `online`, e con l'ok della persona:

```bash
gh variable set DEPLOY_ENABLED --body true --repo 4L3SS104/incubatore
```

**Controllo:** rilancia l'ultima CI di `main` e guarda il job *Deploy sul mini PC*. Se risulta ancora saltato, partirà al prossimo merge su `main`.

```bash
gh run list --repo 4L3SS104/incubatore --workflow ci.yml --branch main --limit 1
gh run rerun ID --repo 4L3SS104/incubatore
gh run watch ID --repo 4L3SS104/incubatore
```

Dopo un deploy riuscito in `~/backup` c'è un file `nido-auto-*.dump`.

## Passo 7 · Prova finale

Dal telefono **con i dati mobili**, non dal Wi-Fi di casa:

- [ ] l'indirizzo si apre in HTTPS, senza avvisi
- [ ] il login funziona e resta attivo ricaricando la pagina
- [ ] "Password dimenticata" manda l'email e il link apre il sito pubblico. Serve un account con un'email vera: gli account demo hanno indirizzi finti
- [ ] nessun banner "Invalid PrimeUI License" in basso a destra

Poi, con l'ok della persona, `sudo reboot`. Dopo il riavvio, senza toccare nulla:

- [ ] il sito torna su
- [ ] `docker compose ps` mostra i 4 servizi attivi
- [ ] il runner è di nuovo `online`

## Quando hai finito

Riferisci alla persona: indirizzo pubblico, esito di ogni controllo, cosa non è stato provato. Ricordale di:

- dare agli esaminatori l'indirizzo e le password demo scelte al passo 4: quelle del README qui non valgono;
- togliere il runner **prima** di un'eventuale pubblicazione del repository (vedi [`deploy.md`](deploy.md#accendere-la-cd-una-volta-sola)).

## Se qualcosa non va

| Problema | Cosa controllare |
|---|---|
| `permission denied` su Docker | gruppo `docker` non ancora attivo: uscire e rientrare. Per il runner: `cd ~/actions-runner && sudo ./svc.sh stop && sudo ./svc.sh start` |
| 502 dall'indirizzo pubblico | `docker compose ps`, `docker compose logs --tail 50 backend` |
| `P1000` o password errata nei log del backend | `POSTGRES_PASSWORD` cambiata dopo la prima creazione: rimettere quella di prima |
| Il login non resta attivo | il sito va aperto in `https://`, non con l'IP |
| Le email non arrivano | `docker compose logs backend`, poi `SMTP_*`; dopo una modifica `docker compose up -d backend` |
| Deploy fermo in attesa | runner spento o senza etichetta `nido-prod` |
| Deploy fallito su `git checkout` | file modificati in `~/incubatore`: `git status` |
