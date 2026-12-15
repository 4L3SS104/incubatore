# Deploy su un mini PC con Arch Linux

Nido gira con Docker Compose sul mini PC. **Tailscale Funnel** lo pubblica su un indirizzo HTTPS fisso (`https://<pc>.<tailnet>.ts.net`), gratis, senza dominio e senza aprire porte sul router.

```
browser ──HTTPS──> Tailscale Funnel ──> 127.0.0.1:8080 (nginx) ──> backend ──> db
```

HTTPS è obbligatorio: il cookie del refresh token è `secure`, quindi su `http://<ip>` la sessione non si rinnova.

## 1. Pacchetti

```bash
sudo pacman -Syu --needed docker docker-compose docker-buildx tailscale git github-cli openssl
sudo systemctl enable --now docker.service tailscaled.service
```

Se `pacman` ha aggiornato il kernel, riavviate prima di continuare: finché non lo fate Docker può non partire.

Il mini PC non deve andare in sospensione:

```bash
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
```

## 2. Indirizzo pubblico

```bash
sudo tailscale up                  # apre un link per accedere
sudo tailscale funnel --bg 8080    # la prima volta dà un link per abilitare Funnel e HTTPS
sudo tailscale funnel status       # mostra l'indirizzo pubblico
```

Segnate l'indirizzo: serve al passo 4. Finché Nido non è avviato risponde con un errore 502, è normale.

Con `--bg` Funnel riparte da solo dopo un riavvio. Nella [console di Tailscale](https://login.tailscale.com/admin/machines) aprite il menu del mini PC e scegliete **Disable key expiry**, altrimenti dopo qualche mese il PC esce dalla rete e il sito va giù.

## 3. Codice

Il repository è privato, quindi prima si accede a GitHub.

```bash
gh auth login
gh repo clone 4L3SS104/incubatore ~/incubatore -- -b main
cd ~/incubatore
```

Create `docker-compose.override.yml` (è in `.gitignore`). Così le porte rispondono solo dal mini PC e non dalla rete di casa: ci si arriva solo passando dal tunnel.

```yaml
services:
  frontend:
    ports: !override
      - '127.0.0.1:8080:80'
  mailpit:
    ports: !override
      - '127.0.0.1:8025:8025'
```

## 4. Configurazione

```bash
cp .env.example .env
chmod 600 .env
```

Compilate `.env` **prima del primo avvio**:

| Variabile | Valore |
|---|---|
| `APP_URL`, `CORS_ORIGIN` | l'indirizzo del passo 2, senza `/` finale |
| `TRUST_PROXY_HOPS` | `2` (tunnel + nginx) |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | due valori diversi, ognuno da `openssl rand -base64 48` |
| `POSTGRES_PASSWORD` | `openssl rand -hex 24`; la stessa password va dentro `DATABASE_URL` |
| `SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD` | nuove, non quelle del README |
| `SEED_DEMO` | `true` per la demo, `false` per avere solo admin e cataloghi |
| `SMTP_*`, `MAIL_FROM` | un account Gmail, come spiegato nel [README](../README.md#email-vere-con-gmail-facoltativo). Con Mailpit gli utenti non ricevono le email |

Password del seed e del database valgono solo alla **prima** creazione: cambiarle dopo in `.env` non aggiorna gli account, e nel caso del database impedisce al backend di collegarsi.

## 5. Avvio

```bash
sudo docker compose up -d --build
sudo docker compose ps
curl -fsS http://localhost:8080/api/health
```

Controlli da fare **da un'altra rete** (per esempio dal telefono con i dati mobili):

- [ ] l'indirizzo pubblico si apre in HTTPS;
- [ ] il login funziona e resta attivo ricaricando la pagina;
- [ ] "password dimenticata" manda l'email e il link apre il sito pubblico;
- [ ] dopo `sudo reboot` il sito torna su da solo.

## Chi può entrare

L'indirizzo è raggiungibile da chiunque, anche la documentazione API su `/api/docs`. Si registra però solo chi ha un'email dei domini ammessi (`itsincom.it`, `studenti.itsincom.it`) e l'admin approva ogni account. Per far provare Nido agli altri usate gli account demo.

## Aggiornare

**Da soli, con la CD.** Ogni push su `main` (cioè ogni PR `develop` → `main` unita) fa partire la CI. Se lint, test, build ed E2E passano, il job *Deploy sul mini PC* di `.github/workflows/ci.yml`:

1. porta `~/incubatore` al commit appena unito;
2. salva il database in `~/backup/nido-auto-*.dump` (restano gli ultimi 10);
3. costruisce le immagini con il sito ancora online: se la build fallisce resta la versione di prima;
4. riavvia i container e aspetta che `/api/health` risponda, altrimenti il job diventa rosso e mostra i log.

Le migrazioni partono da sole all'avvio del backend e non tornano indietro da sole.

**A mano**, se serve:

```bash
cd ~/incubatore
git fetch && git checkout --detach origin/main
./scripts/deploy.sh
```

Non modificate i file dentro `~/incubatore` sul mini PC (a parte `.env` e `docker-compose.override.yml`, che git ignora): bloccherebbero l'aggiornamento.

### Accendere la CD (una volta sola)

Serve un *runner* di GitHub Actions sul mini PC. È il runner a collegarsi a GitHub, quindi non si aprono porte. Fatelo dopo il passo 5, con Nido già avviato.

1. Il vostro utente deve poter usare Docker senza `sudo` (vale quanto dargli i permessi di root). Poi uscite e rientrate:

   ```bash
   sudo pacman -S --needed icu krb5
   sudo usermod -aG docker "$USER"
   ```

2. Su GitHub aprite **Settings → Actions → Runners → New self-hosted runner**, scegliete Linux e lanciate i comandi di *Download* in `~/actions-runner`. Al posto del comando `config.sh` mostrato usate questo, con il token della pagina:

   ```bash
   cd ~/actions-runner
   ./config.sh --url https://github.com/4L3SS104/incubatore --token TOKEN --labels nido-prod --unattended
   ```

3. Installatelo come servizio, così riparte dopo un riavvio:

   ```bash
   sudo ./svc.sh install "$USER"
   sudo ./svc.sh start
   ```

4. In **Settings → Secrets and variables → Actions → Variables** create `DEPLOY_ENABLED` con valore `true`. Per spegnere la CD mettete `false`.

Password e chiavi restano solo nel `.env` del mini PC: GitHub non le riceve.

> **Prima di rendere pubblico il repository togliete il runner** (`sudo ./svc.sh uninstall`, poi *Remove* dalla pagina Runners). Con un repository pubblico chiunque potrebbe aprire una PR che esegue comandi sul mini PC.

### Tornare a una versione precedente

```bash
cd ~/incubatore
git checkout --detach COMMIT
./scripts/deploy.sh
```

Se nel frattempo è cambiato lo schema del database va ripristinato anche il backup fatto prima dell'aggiornamento. **Attenzione:** i dati inseriti dopo quel backup si perdono.

```bash
docker compose stop backend
docker compose exec -T db sh -c 'dropdb -U "$POSTGRES_USER" --force "$POSTGRES_DB" && createdb -U "$POSTGRES_USER" "$POSTGRES_DB"'
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner' < ~/backup/nido-auto-DATA.dump
docker compose start backend
```

## Backup

La CD salva solo il database. Per un backup completo, anche dei file caricati:

```bash
mkdir -p ~/backup
sudo docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > ~/backup/nido-$(date +%F).dump
sudo docker compose exec -T backend tar -C /data -cz uploads > ~/backup/uploads-$(date +%F).tar.gz
```

Non usate `docker compose down -v`: cancella database e file caricati.

## Se qualcosa non va

| Problema | Cosa controllare |
|---|---|
| 502 dall'indirizzo pubblico | `sudo docker compose ps` e `sudo docker compose logs backend` |
| L'indirizzo non risponde | `sudo tailscale funnel status`, `systemctl status tailscaled` |
| La chat non si collega | `CORS_ORIGIN` deve essere identico all'indirizzo pubblico, poi `sudo docker compose up -d backend` |
| I link nelle email portano a `localhost` | `APP_URL`, poi `sudo docker compose up -d backend` |
| Il job di deploy resta in attesa | il runner è spento: `cd ~/actions-runner && sudo ./svc.sh status` |
| Togliere Nido da Internet | `sudo tailscale funnel reset` |
