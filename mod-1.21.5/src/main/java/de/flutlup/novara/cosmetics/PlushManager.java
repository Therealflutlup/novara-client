package de.flutlup.novara.cosmetics;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/** Plüschis der Spieler (Stil, Skin, Platz) – kommen mit den Cosmetics vom Backend. */
public final class PlushManager {
    private PlushManager() {}

    /** pos: pet, shoulder, back, head, belt */
    public record Plush(String style, String skin, String pos, boolean sit) {}
    /** Guertel-Item mit Farbe (#RRGGBB oder null) und Platz (left, right, back). */
    public record Belt(String id, String color, String pos) {}

    private static final Map<UUID, List<Plush>> PLUSHES = new ConcurrentHashMap<>();
    private static final Map<String, Boolean> SLIM = new ConcurrentHashMap<>();

    public static List<Plush> get(UUID id) { return PLUSHES.get(id); }

    private static final Map<UUID, Belt> BELT = new ConcurrentHashMap<>();
    public static String belt(UUID id) { Belt b = BELT.get(id); return b == null ? null : b.id(); }
    public static Belt beltInfo(UUID id) { return BELT.get(id); }
    public static void putBelt(UUID id, JsonElement e) {
        if (e == null || e.isJsonNull()) { BELT.remove(id); return; }
        if (e.isJsonPrimitive()) { BELT.put(id, new Belt(e.getAsString(), null, "left")); return; }
        if (!e.isJsonObject()) { BELT.remove(id); return; }
        JsonObject o = e.getAsJsonObject();
        String bid = o.has("id") && !o.get("id").isJsonNull() ? o.get("id").getAsString() : null;
        if (bid == null) { BELT.remove(id); return; }
        String color = o.has("color") && !o.get("color").isJsonNull() ? o.get("color").getAsString() : null;
        String pos = o.has("pos") && !o.get("pos").isJsonNull() ? o.get("pos").getAsString() : "left";
        BELT.put(id, new Belt(bid, color, pos));
    }

    public static void put(UUID id, JsonElement arr) {
        if (arr == null || !arr.isJsonArray() || arr.getAsJsonArray().isEmpty()) { PLUSHES.remove(id); return; }
        List<Plush> l = new ArrayList<>();
        for (JsonElement e : (JsonArray) arr) {
            if (!e.isJsonObject()) continue;
            JsonObject o = e.getAsJsonObject();
            String style = o.has("style") ? o.get("style").getAsString() : "classic";
            String skin = o.has("skin") ? o.get("skin").getAsString() : null;
            String pos = o.has("pos") ? o.get("pos").getAsString() : "shoulder";
            boolean sit = o.has("sit") ? o.get("sit").getAsBoolean() : (pos.equals("shoulder") || pos.equals("head"));
            if (skin == null || !skin.matches("[A-Za-z0-9_]{1,16}")) continue;
            l.add(new Plush(style, skin, pos, sit));
            if (l.size() >= 3) break;
        }
        if (l.isEmpty()) PLUSHES.remove(id); else PLUSHES.put(id, l);
    }

    /** Schmale Arme? (einmal beim Backend nachfragen, bis dahin breit) */
    public static boolean slim(String skin) {
        String k = skin.toLowerCase(java.util.Locale.ROOT);
        Boolean b = SLIM.get(k);
        if (b != null) return b;
        SLIM.put(k, false);
        StandManager.skinInfo(skin, s -> SLIM.put(k, s));
        return false;
    }
}
