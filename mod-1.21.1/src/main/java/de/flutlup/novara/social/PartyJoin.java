package de.flutlup.novara.social;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * Party aus dem Launcher: legt der Launcher "granit-join.txt" in den Spielordner
 * (Zeile 1 "world", Zeile 2 Host-UUID, Zeile 3 Name), tritt das Spiel im Hauptmenue
 * automatisch der freigegebenen Welt bei.
 */
public final class PartyJoin {
    private PartyJoin() {}
    private static int ticks = 0;
    private static boolean done = false;

    public static void tick(boolean inWorld, boolean hasScreen) {
        if (done || inWorld || !hasScreen || ++ticks % 20 != 0) return;
        if (ticks > 20 * 120) { done = true; return; } // nach 2 Minuten aufgeben
        if (CosmeticsManager.token() == null) return;
        Path f = net.fabricmc.loader.api.FabricLoader.getInstance().getGameDir().resolve("granit-join.txt");
        if (!Files.exists(f)) { done = true; return; }
        done = true;
        try {
            String[] l = Files.readString(f, StandardCharsets.UTF_8).split("\\R");
            Files.deleteIfExists(f);
            if (l.length >= 2 && "world".equals(l[0].trim())) {
                String host = l[1].trim(), name = l.length > 2 ? l[2].trim() : "deinem Freund";
                Granit.notify("Party", "Trete der Welt von " + name + " bei …");
                WorldShare.join(host, name, err -> { if (err != null) Granit.notify("Party", err); });
            }
        } catch (Exception e) {
            try { Files.deleteIfExists(f); } catch (Exception ignored) {}
        }
    }
}
