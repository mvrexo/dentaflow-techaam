#!/usr/bin/env bash
# DentaFlow — roll back a live deployment to a backup created by deploy/update.sh.
#
# Usage:
#   ./deploy/rollback.sh /var/www/dentaflow ~/dentaflow-backups/20261202_161500
#
# Restores the application tree and the SQLite database, then restarts the service.
# It does not touch files created after the backup unless they collide with it.

set -euo pipefail

APP_DIR="${1:-}"
BACKUP_DIR="${2:-}"
[[ -d "$APP_DIR" && -d "$BACKUP_DIR" ]] || { echo "usage: $0 <app-dir> <backup-dir>" >&2; exit 2; }
[[ -f "$BACKUP_DIR/app.tar.gz" ]] || { echo "missing $BACKUP_DIR/app.tar.gz" >&2; exit 2; }

log() { printf '[%s] %s\n' "$(date +%H:%M:%S)" "$*"; }

SERVICE_KIND="manual"; SERVICE_NAME=""
[[ -f "$BACKUP_DIR/service.txt" ]] && read -r SERVICE_KIND SERVICE_NAME < "$BACKUP_DIR/service.txt"

log "restoring application tree from $BACKUP_DIR"
tar xzf "$BACKUP_DIR/app.tar.gz" -C "$APP_DIR"

if [[ -f "$BACKUP_DIR/db.sqlite" && -f "$BACKUP_DIR/db-path.txt" ]]; then
  DB_REL="$(cat "$BACKUP_DIR/db-path.txt")"
  log "restoring database to $DB_REL"
  cp "$BACKUP_DIR/db.sqlite" "$APP_DIR/$DB_REL"
  rm -f "$APP_DIR/$DB_REL-wal" "$APP_DIR/$DB_REL-shm" 2>/dev/null || true
fi

log "restarting service ($SERVICE_KIND ${SERVICE_NAME:-manual})"
case "$SERVICE_KIND" in
  systemd) sudo systemctl restart "$SERVICE_NAME" ;;
  pm2)     pm2 restart "$SERVICE_NAME" ;;
  docker)  docker compose up -d --build ;;
  *)       log "manual mode: restart the gateway process yourself" ;;
esac

for i in $(seq 1 30); do
  curl -sf --max-time 3 http://127.0.0.1:8789/local/ai/status >/dev/null 2>&1 && break
  sleep 1
done
log "post-rollback status: $(curl -s --max-time 5 http://127.0.0.1:8789/local/ai/status | head -c 120)"
log "rollback complete"
