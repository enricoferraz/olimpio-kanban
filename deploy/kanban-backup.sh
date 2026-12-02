#!/bin/bash
# Backup consistente do SQLite com o servidor no ar. Roda como usuario kanban.
set -euo pipefail
cd /
DESTINO=/var/lib/olimpio-kanban/backups
mkdir -p "$DESTINO"
ARQUIVO="$DESTINO/kanban-$(date +%F).db"
/usr/local/bin/node /opt/olimpio-kanban/server.js backup "$ARQUIVO"
find "$DESTINO" -name 'kanban-*.db' -mtime +14 -delete
echo "backup ok: $ARQUIVO"
