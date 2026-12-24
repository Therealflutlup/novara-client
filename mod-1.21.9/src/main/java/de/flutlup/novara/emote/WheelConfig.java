package de.flutlup.novara.emote;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import net.fabricmc.loader.api.FabricLoader;

/** Belegung des Emote-Kreises (welche Emotes auf welchen Plaetzen liegen). */
public final class WheelConfig {
    public static final int MIN = 4, MAX = 10;
    private static int slots = 8;
    private static final List<String> IDS = new ArrayList<>();
    private static boolean loaded;

    private WheelConfig() {}

    private static Path file() { return FabricLoader.getInstance().getConfigDir().resolve("novara").resolve("emote-wheel.txt"); }

    private static void load() {
        if (loaded) return;
        loaded = true;
        try {
            Path f = file();
            if (!Files.exists(f)) return;
            for (String line : Files.readAllLines(f, StandardCharsets.UTF_8)) {
                line = line.trim();
                if (line.startsWith("slots=")) slots = clamp(Integer.parseInt(line.substring(6).trim()));
                else if (line.startsWith("slot=")) IDS.add(line.substring(5).trim());
            }
        } catch (Exception ignored) {}
    }

    public static void save() {
        try {
            StringBuilder sb = new StringBuilder("slots=" + slots + "\n");
            for (int i = 0; i < slots; i++) sb.append("slot=").append(get(i) == null ? "" : get(i)).append('\n');
            Files.createDirectories(file().getParent());
            Files.writeString(file(), sb.toString(), StandardCharsets.UTF_8);
        } catch (Exception ignored) {}
    }

    private static int clamp(int n) { return Math.max(MIN, Math.min(MAX, n)); }

    public static int slots() { load(); return slots; }

    public static void setSlots(int n) { load(); slots = clamp(n); save(); }

    /** Emote auf Platz i (oder null, wenn leer). */
    public static String get(int i) {
        load();
        if (i < 0 || i >= IDS.size()) return null;
        String s = IDS.get(i);
        return s == null || s.isEmpty() ? null : s;
    }

    public static void set(int i, String id) {
        load();
        while (IDS.size() <= i) IDS.add("");
        IDS.set(i, id == null ? "" : id);
        save();
    }

    /** Wurde der Kreis schon einmal angepasst? */
    public static boolean configured() {
        load();
        for (String s : IDS) if (s != null && !s.isEmpty()) return true;
        return false;
    }

    /** Plaetze mit den eigenen Emotes der Reihe nach fuellen. */
    public static void autoFill(List<String> owned) {
        load();
        IDS.clear();
        for (int i = 0; i < slots && i < owned.size(); i++) IDS.add(owned.get(i));
        save();
    }

    /** Was der Kreis gerade zeigt: angepasste Plaetze oder automatisch die eigenen Emotes. */
    public static List<String> resolve(List<String> owned) {
        load();
        List<String> out = new ArrayList<>();
        if (!configured()) {
            for (int i = 0; i < Math.min(slots, owned.size()); i++) out.add(owned.get(i));
            return out;
        }
        for (int i = 0; i < slots; i++) {
            String id = get(i);
            out.add(id != null && owned.contains(id) ? id : null);
        }
        return out;
    }
}
