#!/usr/bin/env bash
# CurseForge-API-Schluessel fuer das Granit-Backend eintragen (console.curseforge.com -> API keys)
set -e
TARGET="$HOME/novara-backend"
echo "CurseForge-API-Schlüssel einfügen (wird nicht angezeigt):"
read -r -s KEY; echo
[ -z "$KEY" ] && { echo "Kein Schlüssel – nichts geändert."; exit 1; }
printf '%s' "$KEY" > "$TARGET/.cf_key"
chmod 600 "$TARGET/.cf_key"
sudo systemctl restart novara-backend
# Backend braucht nach dem Neustart ein paar Sekunden
OUT=""
for i in $(seq 1 15); do
  sleep 1
  OUT=$(curl -s "http://127.0.0.1:8787/api/cf/v1/mods/search?gameId=432&classId=6&pageSize=1" || true)
  [ -n "$OUT" ] && break
done
if echo "$OUT" | grep -q '"data"'; then
  echo "Fertig – CurseForge funktioniert."
else
  echo "CurseForge antwortet nicht richtig. Antwort vom Backend:"
  echo "$OUT" | head -c 300; echo
fi
