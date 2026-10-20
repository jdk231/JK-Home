#!/bin/sh
set -eu
case "${PUID:-99}" in *[!0-9]*|'') echo 'PUID must be numeric' >&2; exit 1;; esac
case "${PGID:-100}" in *[!0-9]*|'') echo 'PGID must be numeric' >&2; exit 1;; esac
if [ "$(id -u)" = '0' ]; then
  mkdir -p /data
  chown "$PUID:$PGID" /data
  # Include legacy database files so existing installations can migrate on start.
  for file in /data/calendar-app.sqlite /data/calendar-app.sqlite-wal /data/calendar-app.sqlite-shm /data/hearth.sqlite /data/hearth.sqlite-wal /data/hearth.sqlite-shm; do
    if [ -f "$file" ]; then chown "$PUID:$PGID" "$file"; fi
  done
  exec su-exec "$PUID:$PGID" "$@"
fi
exec "$@"
