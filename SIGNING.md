# Code-Signing-Policy – Granit Client

Die offiziellen Windows-Downloads des Granit Client (Launcher: `Granit-Launcher-Setup-*.exe`
und `Granit-Launcher-Portable-*.exe`) werden aus dem getaggten Quellcode dieses
öffentlichen Repositories (`Therealflutlup/novara-client`) über GitHub Actions
(`.github/workflows/build.yml`) gebaut und anschließend Authenticode-signiert.

## Zertifikat

Die Windows-Releases werden über das kostenlose Open-Source-Programm der
**SignPath Foundation** signiert. Das Zertifikat ist auf die SignPath Foundation
ausgestellt; sie bestätigt, dass die signierten Binärdateien direkt aus dem
Quellcode dieses öffentlichen Repositories entstehen.

> Free code signing provided by [SignPath.io](https://signpath.io), certificate by [SignPath Foundation](https://signpath.org).

## Projekt

- **Lizenz:** MIT (OSI-anerkannt) – siehe [`LICENSE`](LICENSE)
- **Quellcode:** https://github.com/Therealflutlup/novara-client
- **Build:** vollständig automatisiert auf GitHub-gehosteten Runnern
  (`.github/workflows/build.yml`), ohne manuelle Zwischenschritte vor dem Signieren.

## Rollen

| Rolle | Wer | Rechte |
| --- | --- | --- |
| Author | jede Person | darf einen Pull Request öffnen |
| Reviewer / Maintainer | [@Therealflutlup](https://github.com/Therealflutlup) | darf Änderungen prüfen, mergen und ein signiertes Release auslösen |

Signierte Releases können nur Maintainer auslösen, indem sie ein `v*`-Tag setzen bzw.
ein Release veröffentlichen. Jede Signier-Anfrage wird bei SignPath protokolliert.

## Was signiert wird

- `Granit-Launcher-Setup-*.exe` (Installer)
- `Granit-Launcher-Portable-*.exe` (portable Version)

Die mitgelieferten Fabric-Mod-`.jar`-Dateien sind Minecraft-Mods und werden nicht
über dieses Zertifikat signiert. Fremd-/Upstream-Bibliotheken werden nicht als
Granit-Code dargestellt und nicht mit diesem Zertifikat signiert.

## Sicherheit

- Alle Beteiligten mit Zugriff auf SignPath und das GitHub-Repository nutzen
  Zwei-Faktor-Authentifizierung (MFA).
- Der SignPath-API-Token liegt ausschließlich als GitHub-Actions-Secret vor
  (`SIGNPATH_API_TOKEN`) und erscheint nie im Klartext in Logs oder im Quellcode.
