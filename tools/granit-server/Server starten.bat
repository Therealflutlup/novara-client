@echo off
chcp 65001 >nul
title Granit Server
cd /d "%~dp0"

rem ===== Einstellungen =====
set RAM=4G
set SERVERJAR=server.jar
rem =========================

if not exist "%SERVERJAR%" (
  echo %SERVERJAR% nicht gefunden. Lege diese Datei in den Ordner mit server.jar.
  pause & exit /b 1
)
if not exist "GranitServer.jar" (
  echo GranitServer.jar fehlt. Lege sie neben diese .bat-Datei.
  pause & exit /b 1
)

rem Java suchen: zuerst die Java-Versionen vom Granit Launcher, dann installiertes Java
set "JAVA="
if exist "%APPDATA%\.novara\runtime\java-runtime-epsilon\bin\java.exe" set "JAVA=%APPDATA%\.novara\runtime\java-runtime-epsilon\bin\java.exe"
if not defined JAVA if exist "%APPDATA%\.novara\runtime\java-runtime-delta\bin\java.exe" set "JAVA=%APPDATA%\.novara\runtime\java-runtime-delta\bin\java.exe"
if not defined JAVA (
  where java >nul 2>nul && set "JAVA=java"
)
if not defined JAVA (
  echo Kein Java gefunden. Starte einmal Minecraft 1.21.11 im Granit Launcher oder installiere Java 21.
  pause & exit /b 1
)

findstr /i "eula=true" eula.txt >nul 2>nul || (
  echo In eula.txt muss eula=true stehen ^(Minecraft-EULA: https://aka.ms/MinecraftEULA^).
  pause & exit /b 1
)

echo Starte Granit-Verbindung in eigenem Fenster ...
start "Granit-Verbindung" "%JAVA%" -jar GranitServer.jar "%~dp0."

echo Starte Paper-Server mit %RAM% RAM ...
echo (Server stoppen: hier "stop" eingeben)
echo.
"%JAVA%" -Xms1G -Xmx%RAM% -jar "%SERVERJAR%" nogui
echo.
echo Server wurde beendet. Das Fenster "Granit-Verbindung" kannst du jetzt schliessen.
pause
