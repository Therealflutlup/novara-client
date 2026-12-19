#!/usr/bin/env bash
# Richtet den Granit Discord-Bot auf dem Laptop ein (neben dem Backend).
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET="$HOME/granit-discord-bot"

echo "== Granit Discord-Bot =="
NODE_MAJOR=$(node -v 2>/dev/null | sed 's/^v//' | cut -d. -f1 || echo 0)
if [ "${NODE_MAJOR:-0}" -lt 20 ]; then
  echo "Node.js 20 oder neuer fehlt – bitte zuerst das Backend-Setup ausführen."; exit 1
fi

mkdir -p "$TARGET"
cp "$DIR"/*.js "$DIR/package.json" "$TARGET/"
cp "$DIR"/avatar-*.png "$TARGET/" 2>/dev/null || true
cd "$TARGET"

if [ ! -f .env ]; then
  echo
  echo "Bot-Token aus dem Discord Developer Portal (Bot -> Reset Token):"
  read -r -s TOKEN; echo
  echo "ID deines Discord-Servers (Rechtsklick auf den Server -> Server-ID kopieren):"
  read -r GUILD
  printf 'DISCORD_TOKEN=%s\nGUILD_ID=%s\nBACKEND_URL=http://127.0.0.1:8787\nWEBSITE_URL=https://granit-client.de\n' "$TOKEN" "$GUILD" > .env
  chmod 600 .env
fi

if ! grep -q '^GROQ_API_KEY=' .env; then
  echo
  echo "Groq-API-Schlüssel für den Ticket-Assistenten (console.groq.com -> API Keys)."
  echo "Wird nicht angezeigt. Einfach Enter = später."
  read -r -s GROQ; echo
  if [ -n "$GROQ" ]; then printf 'GROQ_API_KEY=%s\n' "$GROQ" >> .env; echo "-> Groq-Schlüssel gespeichert."; fi
fi

echo "-> Pakete installieren ..."
npm install --omit=dev --no-audit --no-fund

NODE_BIN=$(command -v node)
sudo tee /etc/systemd/system/granit-discord-bot.service >/dev/null <<UNIT
[Unit]
Description=Granit Discord-Bot
After=network-online.target novara-backend.service
Wants=network-online.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$TARGET
ExecStart=$NODE_BIN $TARGET/bot.js
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
UNIT
sudo systemctl daemon-reload
sudo systemctl enable --now granit-discord-bot
sudo systemctl restart granit-discord-bot
sleep 3
systemctl --no-pager status granit-discord-bot | head -12
echo
echo "Fertig. Schreib auf deinem Discord-Server /einrichten, um Kanäle und Rollen anzulegen."
