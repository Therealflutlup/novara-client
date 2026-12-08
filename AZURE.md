# Eigener Spielstart: Azure-App anlegen und bei Mojang freischalten lassen

Damit der Novara Launcher Minecraft **ohne** den offiziellen Minecraft Launcher starten kann, braucht er eine eigene
Microsoft-Anmeldung. Dafür legst du einmalig eine (kostenlose) App bei Microsoft an und lässt sie von Mojang freischalten.
Bis die Freischaltung da ist, startet der Launcher Minecraft automatisch über den offiziellen Launcher – du kannst also
die ganze Zeit normal spielen.

## 1. App anlegen

1. Öffne <https://entra.microsoft.com> (oder <https://portal.azure.com>) und melde dich mit deinem Microsoft-Konto an.
   Falls Microsoft ein Azure-Konto verlangt: Das kostenlose Konto reicht, App-Registrierungen kosten nichts.
2. **App-Registrierungen → Neue Registrierung**
   - Name: `Novara Launcher`
   - Unterstützte Kontotypen: **Nur persönliche Microsoft-Konten**
   - Umleitungs-URI: leer lassen
   - **Registrieren** klicken
3. Links **Authentifizierung** öffnen → ganz unten **Öffentliche Clientflows zulassen: Ja** → **Speichern**.
4. Unter **Übersicht** die **Anwendungs-ID (Client-ID)** kopieren.

## 2. Im Launcher eintragen und einmal anmelden

1. Novara Launcher → **Einstellungen → Konto** → Client-ID einfügen.
2. **Mit Microsoft anmelden** klicken und den Code im Browser eingeben.
3. Es erscheint die Meldung, dass die App noch nicht freigeschaltet ist – das ist richtig so.
   Mojang verlangt, dass die App schon einmal benutzt wurde, bevor man den Antrag stellt.

## 3. Freischaltung beantragen

Formular: <https://aka.ms/mce-reviewappid>

- Client-ID der App eintragen
- Beschreibung, z. B.: *„Privater Launcher für mich und meine Freunde. Er nutzt die Anmeldung nur, um Minecraft: Java Edition
  zu starten und den Spielernamen anzuzeigen. Quellcode: https://github.com/Therealflutlup/novara-client“*

Die Prüfung kann einige Tage bis Wochen dauern. Danach einfach im Launcher noch einmal anmelden – ab dann startet
Minecraft direkt aus dem Novara Launcher (Einstellungen → Start → „Automatisch“).
