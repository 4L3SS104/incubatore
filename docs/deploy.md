# Deploy su un mini PC con Arch Linux

Nido gira con Docker Compose sul mini PC. **Tailscale Funnel** lo pubblica su un indirizzo HTTPS fisso (`https://<pc>.<tailnet>.ts.net`), gratis, senza dominio e senza aprire porte sul router.

```
browser ──HTTPS──> Tailscale Funnel ──> 127.0.0.1:8080 (nginx) ──> backend ──> db
```

HTTPS è obbligatorio: il cookie del refresh token è `secure`, quindi su `http://<ip>` la sessione non si rinnova.

## 1. Pacchetti

```bash
sudo pacman -Syu --needed docker docker-compose docker-buildx tailscale git openssl
sudo systemctl enable --now docker.service tailscaled.service
sudo usermod -aG docker "$USER"    # per lanciare scripts/deploy.sh senza sudo; vale quanto i permessi di root
```

Il gruppo `docker` vale dal login successivo: uscite e rientrate.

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

Il repository è pubblico: per scaricarlo non serve accedere a GitHub.

```bash
git clone -b main https://github.com/4L3SS104/incubatore.git ~/incubatore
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

Si aggiorna a mano, dal mini PC, dopo ogni PR `develop` → `main` unita e con la CI di `main` verde:

```bash
cd ~/incubatore
git fetch && git checkout --detach origin/main
./scripts/deploy.sh
```

Lo script:

1. salva il database in `~/backup/nido-auto-*.dump` (restano gli ultimi 10);
2. costruisce le immagini con il sito ancora online: se la build fallisce resta la versione di prima;
3. riavvia i container e aspetta che `/api/health` risponda, altrimenti mostra i log e termina con un errore.

Le migrazioni partono da sole all'avvio del backend e non tornano indietro da sole.

Non modificate i file dentro `~/incubatore` sul mini PC (a parte `.env` e `docker-compose.override.yml`, che git ignora): bloccherebbero l'aggiornamento.

### Perché non c'è il deploy automatico

Fino al 16/12/2026 un *runner* di GitHub Actions sul mini PC aggiornava il sito a ogni push su `main`. È stato tolto prima di rendere pubblico il repository.

> **Non ricollegate un runner al mini PC finché il repository è pubblico.** Chiunque potrebbe aprire una PR che esegue comandi su quel PC.

Il job *Deploy sul mini PC* è ancora in `.github/workflows/ci.yml`, ma viene saltato perché la variabile `DEPLOY_ENABLED` è `false`. Lasciatela così: con `true` e nessun runner, il job resterebbe in attesa.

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

`scripts/deploy.sh` salva solo il database. Per un backup completo, anche dei file caricati:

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
| Il job di deploy resta in attesa | `DEPLOY_ENABLED` deve essere `false`: il runner non c'è più |
| Togliere Nido da Internet | `sudo tailscale funnel reset` |
