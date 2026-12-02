#!/usr/bin/env bash
# DentaFlow — in-place update for an existing live deployment.
#
# Usage (on the server, as the account that owns the app):
#   ./deploy/update.sh /var/www/dentaflow /tmp/DentaFlow_runtime_<stamp>.zip
#
# What it does, in order:
#   1. records the running service and the current commit/version markers
#   2. backs up the application tree and the SQLite database (consistent copy)
#   3. unpacks the bundle without touching .env or the database
#   4. restarts the service and waits for the gateway to answer
#   5. verifies version markers; on any failure it restores the backup and restarts
#
# It never deletes patient records, never copies a development database and never
# rewrites .env.

set -euo pipefail

APP_DIR="${1:-}"
BUNDLE="${2:-}"

if [[ -z "$APP_DIR" || -z "$BUNDLE" ]]; then
  echo "usage: $0 <app-dir> <runtime-bundle.zip>" >&2
  exit 2
fi
[[ -d "$APP_DIR" ]] || { echo "app dir not found: $APP_DIR" >&2; exit 2; }
[[ -f "$BUNDLE"  ]] || { echo "bundle not found: $BUNDLE" >&2; exit 2; }

STAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="$HOME/dentaflow-backups/$STAMP"
mkdir -p "$BACKUP_DIR"
cd "$APP_DIR"

log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }

# ---------- 1. what is running now ----------
log "recording current state"
git rev-parse HEAD 2>/dev/null > "$BACKUP_DIR/commit.txt" || echo "no-git" > "$BACKUP_DIR/commit.txt"
curl -s --max-time 10 http://127.0.0.1:8789/local/ai/status > "$BACKUP_DIR/ai-status-before.json" 2>/dev/null || true

SERVICE_KIND="manual"
SERVICE_NAME=""
if command -v systemctl >/dev/null 2>&1; then
  UNIT="$(systemctl list-units --type=service --no-legend 2>/dev/null | awk '{print $1}' | grep -i -m1 dentaflow || true)"
  if [[ -n "$UNIT" ]]; then SERVICE_KIND="systemd"; SERVICE_NAME="${UNIT%.service}"; fi
fi
if [[ "$SERVICE_KIND" == "manual" ]] && command -v pm2 >/dev/null 2>&1; then
  PM2_NAME="$(pm2 jlist 2>/dev/null | tr ',' '\n' | grep -o '"name":"[^"]*"' | head -1 | cut -d'"' -f4 || true)"
  if [[ -n "$PM2_NAME" ]]; then SERVICE_KIND="pm2"; SERVICE_NAME="$PM2_NAME"; fi
fi
if [[ "$SERVICE_KIND" == "manual" ]] && [[ -f docker-compose.yml || -f compose.yml ]]; then
  SERVICE_KIND="docker"
fi
echo "$SERVICE_KIND $SERVICE_NAME" > "$BACKUP_DIR/service.txt"
log "service: $SERVICE_KIND ${SERVICE_NAME:-(manual restart required)}"

# ---------- 2. backup tree + database ----------
log "backing up application tree"
tar czf "$BACKUP_DIR/app.tar.gz" -C "$APP_DIR" . \
    --exclude=./.git --exclude=./node_modules --exclude='*.log' 2>/dev/null || true

DB=""
for candidate in dentalflow.db data/dentalflow.db db/dentalflow.db; do
  [[ -f "$candidate" ]] && DB="$candidate" && break
done
if [[ -n "$DB" ]]; then
  log "backing up SQLite database ($DB) consistently"
  if command -v sqlite3 >/dev/null 2>&1; then
    sqlite3 "$DB" ".backup '$BACKUP_DIR/db.sqlite'" || cp "$DB" "$BACKUP_DIR/db.sqlite"
  else
    cp "$DB" "$BACKUP_DIR/db.sqlite"
    [[ -f "$DB-wal" ]] && cp "$DB-wal" "$BACKUP_DIR/db.sqlite-wal" || true
  fi
  echo "$DB" > "$BACKUP_DIR/db-path.txt"
  sqlite3 "$BACKUP_DIR/db.sqlite" "PRAGMA integrity_check;" 2>/dev/null | head -1 > "$BACKUP_DIR/db-integrity.txt" || true
else
  log "no SQLite database found — if this deployment uses PostgreSQL, take a pg_dump backup now"
fi
echo "$BACKUP_DIR" > /tmp/dentaflow-last-backup
log "backup: $BACKUP_DIR"

# ---------- 3. unpack (never .env, never the database) ----------
log "unpacking bundle"
UNPACK_TMP="$(mktemp -d)"
unzip -q "$BUNDLE" -d "$UNPACK_TMP"
if [[ -f "$UNPACK_TMP/.env" ]]; then
  log "refusing to overwrite .env from the bundle"
  rm -f "$UNPACK_TMP/.env"
fi
rm -f "$UNPACK_TMP"/*.db "$UNPACK_TMP"/*.db-wal "$UNPACK_TMP"/*.db-shm "$UNPACK_TMP"/*.log 2>/dev/null || true
cp -a "$UNPACK_TMP/." "$APP_DIR/"
rm -rf "$UNPACK_TMP"

# ---------- 4. restart ----------
log "restarting service"
case "$SERVICE_KIND" in
  systemd) sudo systemctl restart "$SERVICE_NAME" ;;
  pm2)     pm2 restart "$SERVICE_NAME" ;;
  docker)  docker compose up -d --build ;;
  *)       log "manual mode: restart the gateway process yourself (kill the old PID, start serve.py)" ;;
esac

for i in $(seq 1 30); do
  if curl -sf --max-time 3 http://127.0.0.1:8789/local/ai/status >/dev/null 2>&1; then break; fi
  sleep 1
done

# ---------- 5. verify ----------
LOG_FILE="$APP_DIR/serve.log"
PORT_STATE="$(curl -s -o /dev/null -w '%{http_code}' --max-time 5 http://127.0.0.1:8789/ || true)"
PROVIDER="$(curl -s --max-time 10 http://127.0.0.1:8789/local/ai/status | grep -o '"provider"[^,]*' || true)"
log "local gateway: HTTP $PORT_STATE | $PROVIDER"

FAIL=0
[[ "$PORT_STATE" == "200" ]] || FAIL=1
echo "$PROVIDER" | grep -q deepseek || FAIL=1
if [[ -f "$APP_DIR/js/ai.js" ]] && ! grep -q conversation_id "$APP_DIR/js/ai.js"; then FAIL=1; fi

if [[ "$FAIL" -ne 0 ]]; then
  log "VERIFICATION FAILED — restoring backup"
  tar xzf "$BACKUP_DIR/app.tar.gz" -C "$APP_DIR"
  if [[ -n "$DB" && -f "$BACKUP_DIR/db.sqlite" ]]; then cp "$BACKUP_DIR/db.sqlite" "$APP_DIR/$DB"; fi
  case "$SERVICE_KIND" in
    systemd) sudo systemctl restart "$SERVICE_NAME" ;;
    pm2)     pm2 restart "$SERVICE_NAME" ;;
    docker)  docker compose up -d --build ;;
  esac
  log "rolled back to $BACKUP_DIR"
  exit 1
fi

log "update verified — backup kept at $BACKUP_DIR"
echo "rollback: ./deploy/rollback.sh \"$APP_DIR\" \"$BACKUP_DIR\""
