#!/usr/bin/env bash
# Richtet das Novara-Backend auf Linux Mint / Ubuntu ein:
# Node.js prüfen, Dienst anlegen, über Tailscale Funnel ins Internet stellen.
set -e

DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET="$HOME/novara-backend"
PORT=8787

echo "== Novara Backend Einrichtung =="

# 1) Node.js (mindestens Version 18)
NODE_MAJOR=0
if command -v node >/dev/null 2>&1; then
  NODE_MAJOR=$(node -v | sed 's/^v//' | cut -d. -f1)
fi
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo "-> Node.js wird installiert (Version 20) ..."
  sudo apt-get update -y
  sudo apt-get install -y ca-certificates curl gnupg
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
echo "-> Node.js: $(node -v)"

# 2) Dateien an festen Ort kopieren (data.json bleibt bei Updates erhalten)
mkdir -p "$TARGET/capes"
cp "$DIR/server.js" "$DIR/package.json" "$TARGET/"
cp -n "$DIR"/capes/*.png "$TARGET/capes/" 2>/dev/null || true

# 3) Admin-Passwort für News (einmalig erzeugen)
if [ ! -f "$TARGET/.admin_key" ]; then
  head -c 18 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' > "$TARGET/.admin_key"
  chmod 600 "$TARGET/.admin_key"
fi
ADMIN_KEY=$(cat "$TARGET/.admin_key")

# 4) systemd-Dienst
NODE_BIN=$(command -v node)
sudo tee /etc/systemd/system/novara-backend.service >/dev/null <<EOF
[Unit]
Description=Novara Client Backend
After=network-online.target

[Service]
Type=simple
User=$USER
WorkingDirectory=$TARGET
ExecStart=$NODE_BIN server.js
Environment=PORT=$PORT
Environment=ADMIN_KEY=$ADMIN_KEY
Restart=always

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable novara-backend >/dev/null 2>&1
sudo systemctl restart novara-backend
sleep 2

if curl -fsS "http://127.0.0.1:$PORT/" >/dev/null; then
  echo "-> Backend läuft lokal auf Port $PORT"
else
  echo "!! Backend antwortet nicht. Log: sudo journalctl -u novara-backend -n 30"
  exit 1
fi

# 5) Tailscale Funnel (öffentliche HTTPS-Adresse)
sudo tailscale funnel --bg --https=8443 $PORT   # Port 8443, damit der bestehende Funnel auf 443 unberuehrt bleibt
echo
echo "== Fertig =="
sudo tailscale funnel status
echo
echo "Admin-Passwort für News: $ADMIN_KEY  (gespeichert in $TARGET/.admin_key)"
