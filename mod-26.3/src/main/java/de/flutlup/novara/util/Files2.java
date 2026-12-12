package de.flutlup.novara.util;

import java.io.File;
import java.util.Locale;

/** Ordner im Datei-Explorer oeffnen (Minecraft hat dafuer seit 26.x keine Hilfsfunktion mehr). */
public final class Files2 {
    private Files2() {}
    public static void open(File dir) {
        String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
        String[] cmd = os.contains("win") ? new String[]{"explorer.exe", dir.getAbsolutePath()}
                : os.contains("mac") ? new String[]{"open", dir.getAbsolutePath()}
                : new String[]{"xdg-open", dir.getAbsolutePath()};
        try { new ProcessBuilder(cmd).start(); } catch (Exception ignored) {}
    }
}
