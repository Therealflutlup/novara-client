# Granit Discord-Bot einrichten

## 1. Discord-Server
Leg in Discord einen neuen Server an (Plus-Knopf links → „Eigenen erstellen“). Name z. B. „Granit Client“.

## 2. Bot anlegen
1. https://discord.com/developers/applications → **New Application** → Name „Granit“.
2. Links **Bot** → **Reset Token** → Token kopieren (gut aufheben, nie teilen).
3. Auf derselben Seite **Server Members Intent** einschalten und speichern.
4. Links **OAuth2 → URL Generator**: bei Scopes `bot` und `applications.commands` anhaken,
   bei Bot Permissions `Administrator`. Den Link unten öffnen und den Bot auf deinen Server holen.
5. In Discord: Einstellungen → Erweitert → **Entwicklermodus** an. Dann Rechtsklick auf deinen Server → **Server-ID kopieren**.

## 3. Auf dem Laptop starten
```
scp Downloads\granit-discord-bot-1.0.0.tgz flutlup@192.168.178.34:~/
ssh -t flutlup@192.168.178.34 "tar xzf granit-discord-bot-1.0.0.tgz && bash discord-bot/setup.sh"
```
Das Skript fragt einmal nach Token und Server-ID und startet den Bot als Dienst.

## 4. Server aufbauen
Auf deinem Discord-Server `/einrichten` schreiben. Der Bot legt an:
- Rollen: Team, Creator, VIP, Spieler (neue Mitglieder bekommen „Spieler“)
- Kanäle: Info (willkommen, regeln, ankündigungen, download), Community, Hilfe, Creator, Team (nur Team), Sprachkanäle
- Regeln, Begrüßung und Download-Knopf zur Website

## Was der Bot sonst macht
- Status „X Spieler online“ (Spiel und Launcher)
- Neue News aus dem Launcher landen automatisch in #ankündigungen
- Befehle: `/online`, `/download`, `/news`, `/creator CODE`

## Neu in 1.1: /verify und Rollen

1. Bot neu einrichten: `bash setup.sh` (die `.env` bleibt erhalten).
2. Im Discord **/einrichten** einmal ausführen – legt die Rollen **Inhaber, Admin, Moderator, Supporter, Team, Creator, VIP, Verifiziert** und den Kanal **#verifizieren** an.
3. Server-Einstellungen → Rollen: die **Bot-Rolle ganz nach oben** ziehen (sonst darf der Bot die Rollen nicht vergeben). Der Bot braucht die Berechtigung **Rollen verwalten**.
4. Spieler schreiben **/verify**, bekommen einen Code und geben ihn im Launcher unter **Einstellungen → Discord** ein.

Die Rollen kommen aus dem Granit-Konto: Team-Rang (Launcher → Team → Rolle), VIP und Creator-Code. Der Bot gleicht sie alle 2 Minuten ab – wer im Launcher trennt, verliert die Rollen wieder.
Der Schlüssel zwischen Bot und Backend liegt automatisch in `~/novara-backend/.bot_key` – du musst nichts eintippen.
