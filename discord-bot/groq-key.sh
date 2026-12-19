#!/usr/bin/env bash
# Groq-Schluessel fuer den Ticket-Assistenten eintragen oder ersetzen (wird nicht angezeigt).
set -e
ENV="$HOME/granit-discord-bot/.env"
[ -f "$ENV" ] || { echo "Bot ist noch nicht eingerichtet ($ENV fehlt)."; exit 1; }
echo "Groq-API-Schlüssel einfügen (wird nicht angezeigt), dann Enter:"
read -r -s KEY; echo
[ -n "$KEY" ] || { echo "Abgebrochen."; exit 1; }
grep -v '^GROQ_API_KEY=' "$ENV" > "$ENV.tmp" || true
printf 'GROQ_API_KEY=%s\n' "$KEY" >> "$ENV.tmp"
mv "$ENV.tmp" "$ENV"; chmod 600 "$ENV"
pkill -f "granit-discord-bot/bot.js" || true
echo "Gespeichert. Der Bot startet in ein paar Sekunden neu."
