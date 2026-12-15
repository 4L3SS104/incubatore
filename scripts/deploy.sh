#!/usr/bin/env bash
# Mette online il codice presente in questa cartella: backup del database, build, avvio, controllo.
# Lo lancia la CD a ogni push su `main` (.github/workflows/ci.yml); si può usare anche a mano. Vedi docs/deploy.md.
set -euo pipefail
cd "$(dirname "$0")/.."

HEALTH_URL="${HEALTH_URL:-http://localhost:8080/api/health}"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backup}"
KEEP_BACKUPS=10

if [ ! -f .env ]; then
  echo "Manca .env in $PWD: vedi docs/deploy.md, passo 4." >&2
  exit 1
fi

# Le migrazioni partono all'avvio del backend e non tornano indietro: prima si salva il database.
if [ -n "$(docker compose ps -q --status running db)" ]; then
  (
    umask 077
    mkdir -p "$BACKUP_DIR"
    file="$BACKUP_DIR/nido-auto-$(date +%Y%m%d-%H%M%S).dump"
    # Il nome definitivo arriva solo a dump riuscito: un backup a metà non sembra buono.
    docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > "$file.tmp"
    mv "$file.tmp" "$file"
    echo "Backup: $file"
  )
  # Restano gli ultimi backup automatici; quelli fatti a mano hanno un altro nome e non si toccano.
  find "$BACKUP_DIR" -maxdepth 1 -name 'nido-auto-*.dump' | sort -r | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r -d '\n' rm --
fi

# Prima la build, con il sito ancora online: se fallisce resta la versione di prima.
docker compose build
docker compose up -d
# nginx legge l'indirizzo del backend solo all'avvio: se il container è nuovo va riavviato.
docker compose restart frontend

for _ in $(seq 1 60); do
  if curl -fsS --max-time 5 "$HEALTH_URL" > /dev/null 2>&1; then
    echo "Online: $(git rev-parse --short HEAD)"
    docker image prune -f --filter label=com.docker.compose.project=nido > /dev/null
    exit 0
  fi
  sleep 2
done

echo "Il backend non risponde su $HEALTH_URL. Ultimi log:" >&2
docker compose logs --tail 50 backend >&2
exit 1
