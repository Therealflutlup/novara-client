# ✦ Novara Client

Eigener Minecraft-Client im Stil von NoRisk: **Fabric-Mod + Windows-Launcher + Cosmetics-Server**.
Minecraft **1.21.4**, Fabric, Java 21. Kostenlos und Open Source (MIT-Lizenz) – für alle.

> Novara ist ein inoffizielles Fan-Projekt und steht in keiner Verbindung zu Mojang Studios oder Microsoft. „Minecraft“ ist eine Marke von Mojang Synergies AB. Zum Spielen wird ein gekauftes Minecraft: Java Edition benötigt.

| Teil | Ordner | Ergebnis |
|---|---|---|
| Client-Mod | `mod/` | `novara-client-x.y.z.jar` (gebaut von GitHub Actions) |
| Launcher | `launcher/` | `Novara-Launcher-…-nsis.exe` (Installer) und `…-portable.exe` |
| Backend | `backend/` | Node.js-Server für Capes, ✦-Symbol und News |

---

## Funktionen

**Menü:** Rechte Shift-Taste → alle Module mit Einstellungen, eigener Taste pro Modul, HUD-Editor, Cosmetics, FPS-Boost.

**HUD (frei verschiebbar, Größe per Mausrad):** FPS · CPS · Koordinaten mit Richtung, Biom und Nether-Umrechnung · Ping · Keystrokes (WASD, Maus mit CPS, Leertaste) · Rüstung mit Haltbarkeit · Trank-Effekte mit Restzeit · Minimap mit Spielern und Wegpunkten · Wegpunkt-Kompass · Uhr · Server-IP · TPS · Tempo · RAM

**Grafik:** Zoom (Taste C, Mausrad, weiche Kamera) · Fullbright · eigene Tageszeit · eigenes Wetter · FPS-Boost-Knopf (stellt Grafik auf maximale FPS)

**PvP:** Auto-Sprint · Freelook (linke Alt-Taste) · eigenes Fadenkreuz (5 Formen, Farbe, RGB) · Hitboxen · kein Kamera-Wackeln · niedriges Feuer

**Werkzeuge:** Wegpunkte (`/wp add <Name>`, `/wp del`, `/wp list`, `/wp clear`) · automatischer Todespunkt · Auto-GG · Screenshot-Ordner öffnen

**Cosmetics (über dein Backend):** Capes (auch animiert, auch auf der Elytra) · Hüte (Krone, Zylinder, Heiligenschein, Hörner, Partyhut, Katzenohren) · Flügel (Engel, Drache, Fee, Dämon) · Haustiere (Hund, Katze, Fuchs, Papagei, Axolotl, Biene, Allay, Frosch, Hase, Panda) · Partikel-Auren · ✦-Symbol über dem Kopf und in der Tabliste für alle, die Novara nutzen · Anmeldung sicher über den offiziellen Mojang-Sessionserver

**Launcher (v2):** eigene Profile wie bei NoRisk (Version, Loader, RAM, eigene Mods, eigener Spielordner) · Versionsauswahl (alle Releases, optional Snapshots) · Mods, Ressourcenpakete und Shader direkt von Modrinth suchen und installieren (inkl. Abhängigkeiten) · eigener Spielstart mit Microsoft-Anmeldung (siehe AZURE.md), bis dahin Start über den offiziellen Launcher · Cosmetics-Auswahl · Akzentfarbe und Hintergrund frei wählbar · installiert Fabric + Sodium, Lithium, FerriteCore, Entity Culling, ImmediatelyFast, Mod Menu (optional Iris-Shader, Dynamic FPS, Sodium Extra, Continuity) automatisch von Modrinth und hält alles aktuell · legt das Profil „Novara Client“ im offiziellen Minecraft Launcher an · RAM-Einstellung · News und Cape-Galerie vom Backend

---

## 1. Auf GitHub hochladen und bauen

1. Auf github.com ein neues Repository **`novara-client`** anlegen (der Launcher erwartet standardmäßig `Therealflutlup/novara-client`).
2. Den **gesamten Inhalt** dieses Ordners hochladen – wichtig ist auch der versteckte Ordner `.github`.
   Am einfachsten mit GitHub Desktop oder:
   ```
   git init && git add . && git commit -m "Novara Client"
   git branch -M main
   git remote add origin https://github.com/Therealflutlup/novara-client.git
   git push -u origin main
   ```
3. Unter **Actions** läuft jetzt „Build“. Nach ca. 5 Minuten liegen unten bei *Artifacts* die `.jar` und die `.exe`.

## 2. Release erstellen (damit der Launcher den Client findet)

Rechts auf **Releases → Create a new release** → Tag `v1.0.0` eintippen → **Publish release**.
GitHub Actions baut dann alles und hängt `.jar` und `.exe` automatisch an das Release.
Für Updates einfach ein neues Release mit höherer Nummer (`v1.0.1`, `v1.1.0` …) erstellen – der Launcher holt sich beim nächsten Start immer das neueste.

## 3. Backend starten (z. B. auf deinem Linux-Laptop)

Braucht nur Node.js 18 oder neuer, keine weiteren Pakete:
```
cd backend
ADMIN_KEY=mein-geheimes-passwort node server.js
```
Läuft dann auf Port **8787**. Als Dienst, der immer mitläuft: siehe `backend/novara-backend.service`.

- **Capes hinzufügen:** PNG im normalen Minecraft-Cape-Format (64×32) in `backend/capes/` legen, Dateiname nur Kleinbuchstaben, Zahlen, `-` oder `_` (z. B. `drache.png`). Sechs Beispiel-Capes sind schon dabei.
- **News posten** (erscheinen im Launcher):
  ```
  curl -X POST http://localhost:8787/api/news -H "Authorization: Bearer mein-geheimes-passwort" -d '{"title":"Update 1.1","text":"Neue Capes!"}'
  ```
- **Freunde außerhalb deines WLANs:** Port 8787 in der FritzBox auf den Laptop weiterleiten (oder Tailscale/ein VPS nutzen) und die öffentliche Adresse im Launcher eintragen.

## 4. Launcher benutzen

1. `Novara-Launcher-…-nsis.exe` installieren (oder die portable `.exe` direkt starten).
2. **Einstellungen:** Adresse deines Backends eintragen, z. B. `http://192.168.178.20:8787`, und speichern.
3. **SPIELEN** drücken → Fabric und alle Mods werden installiert, danach öffnet sich der offizielle Minecraft Launcher.
4. Dort unten links das Profil **„Novara Client“** wählen und spielen.

Der Novara-Spielordner liegt unter `%APPDATA%\.novara` (eigene Mods, Configs und Screenshots – getrennt von deinem normalen Minecraft).

Windows zeigt beim ersten Start evtl. „Der Computer wurde durch Windows geschützt“, weil die `.exe` nicht signiert ist → *Weitere Informationen → Trotzdem ausführen*.

---

## Gut zu wissen

- **Eigener Spielstart:** Die Azure-App ist fest im Launcher hinterlegt. Sobald Mojang sie freigeschaltet hat, startet der Launcher Minecraft für alle direkt – niemand muss etwas eintragen. Bis dahin läuft der Start über den offiziellen Launcher (siehe AZURE.md).
- **Warum startete der Launcher Minecraft früher nicht selbst?** Für eine eigene Microsoft-Anmeldung braucht man eine Azure-App, die Mojang extra freischalten muss. Deshalb nutzt Novara – wie viele Mod-Installer – den offiziellen Launcher für Login und Start. Das ist auch am sichersten für dein Konto.
- **Freelook** ist auf manchen Servern (z. B. Hypixel) nicht erlaubt – dort im Menü ausschalten.
- **Minecraft-Version:** Der Client ist für 1.21.4 gebaut. Auf neueren Servern kannst du dank ViaVersion meist trotzdem spielen. Für eine andere Version müssen die Versionen in `mod/gradle.properties` und `GAME_VERSION` in `launcher/src/installer.js` angepasst werden (plus evtl. kleine Code-Änderungen).
- **Wenn der Build in GitHub Actions fehlschlägt:** Die Fehlermeldung aus dem Log kopieren – dann lässt sich das gezielt beheben.
- Einstellungen der Mod: `%APPDATA%\.novara\config\novara\config.json`

## Projektstruktur

```
mod/                       Fabric-Mod (Java)
  src/main/java/de/flutlup/novara/
    NovaraClient.java      Einstieg, Tasten, HUD, Events
    module/                Module + Einstellungen (Zoom, Freelook, Fullbright …)
    hud/                   HUD-Elemente (FPS, Keystrokes, Minimap …)
    gui/                   Menü, HUD-Editor, Cosmetics-Bildschirm
    cosmetics/             Verbindung zum Backend, Capes
    waypoint/              Wegpunkte + /wp-Befehl
    mixin/                 Eingriffe in Minecraft
launcher/                  Electron-Launcher
  src/installer.js         Fabric/Mod-Installation, Profil anlegen
  src/main.js              Fenster, Start des offiziellen Launchers
backend/                   Node.js-Server (Capes, Online-Status, News)
.github/workflows/build.yml  baut .jar und .exe, hängt sie an Releases
```
