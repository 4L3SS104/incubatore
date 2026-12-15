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
gh repo clone 4L3SS104/incubatore ~/incubatore -- -b develop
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

```bash
cd ~/incubatore
git pull
sudo docker compose up -d --build
```

Le migrazioni partono da sole all'avvio del backend. Prima di un aggiornamento fate un backup.

## Backup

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
| Togliere Nido da Internet | `sudo tailscale funnel reset` |
