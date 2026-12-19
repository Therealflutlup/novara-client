package de.flutlup.novara.cosmetics;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import de.flutlup.novara.social.Platform;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;

/**
 * Rüstungsständer mit Skin, Cosmetics und eigener Pose.
 * Die Einstellungen liegen im Granit-Backend (je Server), damit alle Granit-Spieler sie sehen.
 */
public final class StandManager {
    private StandManager() {}

    /** Kopf, Körper, linker Arm, rechter Arm, linkes Bein, rechtes Bein – je {x, y, z} in Grad. */
    public static final String[] PARTS = {"head", "body", "leftArm", "rightArm", "leftLeg", "rightLeg"};
    public static final String[] PART_NAMES = {"Kopf", "Körper", "Linker Arm", "Rechter Arm", "Linkes Bein", "Rechtes Bein"};

    public static final class Stand {
        public String skin, owner, cape, hat, wings;
        public boolean slim;
        /** 3D-Model statt Spieler (Erweiterung), mit Groesse, Drehung und Hoehe in Pixeln. */
        public String model;
        public float modelScale = 1f, modelRot = 0f, modelY = 0f;
        public final float[][] pose = new float[6][3];

        public Stand copy() {
            Stand s = new Stand();
            s.skin = skin; s.owner = owner; s.cape = cape; s.hat = hat; s.wings = wings; s.slim = slim;
            s.model = model; s.modelScale = modelScale; s.modelRot = modelRot; s.modelY = modelY;
            for (int i = 0; i < 6; i++) s.pose[i] = pose[i].clone();
            return s;
        }
    }

    private static final Map<UUID, Stand> STANDS = new ConcurrentHashMap<>();
    /** Vorschau beim Bearbeiten (wird statt der gespeicherten Einstellung gezeigt). */
    private static volatile UUID editing;
    private static volatile Stand editingStand;
    private static String loadedFor;
    private static int ticks;

    public static Stand get(UUID id) {
        if (id == null) return null;
        if (id.equals(editing) && editingStand != null) return editingStand;
        return STANDS.get(id);
    }

    public static void preview(UUID id, Stand s) { editing = id; editingStand = s; }
    public static void stopPreview() { editing = null; editingStand = null; }

    /** Schlüssel für den aktuellen Server bzw. die Einzelspielerwelt. */
    public static String serverKey() {
        String s = Platform.currentServer();
        if (s != null) return s.toLowerCase(java.util.Locale.ROOT);
        return Platform.canHostWorld() ? "welt:" + Platform.playerUuid() + ":" + Platform.worldName() : null;
    }

    /** Jede Sekunde vom Spiel-Tick aufgerufen. */
    public static void tick() {
        String key = serverKey();
        if (key == null) { if (loadedFor != null) { STANDS.clear(); loadedFor = null; } return; }
        ticks++;
        if (!key.equals(loadedFor) || ticks % 30 == 0) refresh(key);
    }

    public static void onDisconnect() { STANDS.clear(); loadedFor = null; stopPreview(); }

    private static void refresh(String key) {
        String t = CosmeticsManager.token();
        if (t == null) return;
        loadedFor = key;
        BackendClient.get("/api/stands?server=" + URLEncoder.encode(key, StandardCharsets.UTF_8), t).thenAccept(res -> {
            if (!key.equals(loadedFor) || !res.has("stands")) return;
            Map<UUID, Stand> next = new ConcurrentHashMap<>();
            for (Map.Entry<String, JsonElement> e : res.getAsJsonObject("stands").entrySet()) {
                try { next.put(UUID.fromString(e.getKey()), parse(e.getValue().getAsJsonObject())); } catch (Exception ignored) {}
            }
            STANDS.clear();
            STANDS.putAll(next);
        }).exceptionally(e -> null);
    }

    private static Stand parse(JsonObject o) {
        Stand s = new Stand();
        s.skin = str(o, "skin");
        s.owner = str(o, "ownerName");
        s.slim = o.has("slim") && o.get("slim").getAsBoolean();
        if (o.has("model") && o.get("model").isJsonObject()) {
            JsonObject md = o.getAsJsonObject("model");
            s.model = str(md, "id");
            if (md.has("scale")) s.modelScale = md.get("scale").getAsFloat();
            if (md.has("rot")) s.modelRot = md.get("rot").getAsFloat();
            if (md.has("y")) s.modelY = md.get("y").getAsFloat();
        }
        if (o.has("cosmetics") && o.get("cosmetics").isJsonObject()) {
            JsonObject c = o.getAsJsonObject("cosmetics");
            s.cape = str(c, "cape"); s.hat = str(c, "hat"); s.wings = str(c, "wings");
        }
        if (o.has("pose") && o.get("pose").isJsonObject()) {
            JsonObject p = o.getAsJsonObject("pose");
            for (int i = 0; i < 6; i++) {
                if (!p.has(PARTS[i])) continue;
                JsonArray a = p.getAsJsonArray(PARTS[i]);
                for (int k = 0; k < 3 && k < a.size(); k++) s.pose[i][k] = a.get(k).getAsFloat();
            }
        }
        return s;
    }

    private static String str(JsonObject o, String k) {
        return o.has(k) && !o.get(k).isJsonNull() && !o.get(k).getAsString().isEmpty() ? o.get(k).getAsString() : null;
    }

    public static void save(UUID id, Stand s, Consumer<String> result) {
        send(id, s, false, result);
    }

    public static void remove(UUID id, Consumer<String> result) {
        send(id, null, true, result);
    }

    private static void send(UUID id, Stand s, boolean remove, Consumer<String> result) {
        String t = CosmeticsManager.token(), key = serverKey();
        if (t == null || key == null) { result.accept("Nicht mit Granit verbunden"); return; }
        JsonObject b = new JsonObject();
        b.addProperty("server", key);
        b.addProperty("uuid", id.toString());
        if (remove) b.addProperty("remove", true);
        else {
            b.addProperty("skin", s.skin);
            b.addProperty("slim", s.slim);
            JsonObject c = new JsonObject();
            if (s.cape != null) c.addProperty("cape", s.cape);
            if (s.hat != null) c.addProperty("hat", s.hat);
            if (s.wings != null) c.addProperty("wings", s.wings);
            b.add("cosmetics", c);
            JsonObject p = new JsonObject();
            for (int i = 0; i < 6; i++) {
                JsonArray a = new JsonArray();
                for (int k = 0; k < 3; k++) a.add(Math.round(s.pose[i][k]));
                p.add(PARTS[i], a);
            }
            b.add("pose", p);
            if (s.model != null) {
                b.addProperty("model", s.model);
                b.addProperty("modelScale", s.modelScale);
                b.addProperty("modelRot", s.modelRot);
                b.addProperty("modelY", s.modelY);
            }
        }
        BackendClient.post("/api/stands", b, t).thenAccept(res -> {
            if (remove) STANDS.remove(id); else STANDS.put(id, s.copy());
            Platform.runOnMain(() -> result.accept(null));
        }).exceptionally(e -> {
            Throwable c = e.getCause() != null ? e.getCause() : e;
            String msg = c.getMessage() == null ? "Fehler" : c.getMessage().replaceAll(" \\(HTTP \\d+\\)$", "");
            Platform.runOnMain(() -> result.accept(msg));
            return null;
        });
    }

    /** Ob ein Skin schmale Arme hat (fragt das Backend). */
    public static void skinInfo(String name, Consumer<Boolean> slim) {
        BackendClient.get("/api/skin/" + name + "/info", CosmeticsManager.token()).thenAccept(res -> {
            boolean s = res.has("slim") && res.get("slim").getAsBoolean();
            Platform.runOnMain(() -> slim.accept(s));
        }).exceptionally(e -> null);
    }

    /** Fertige Posen (Grad, wie bei Minecraft-Rüstungsständern). */
    public static final String[] PRESET_NAMES = {"Stehen", "Winken", "Jubeln", "Laufen", "Salutieren", "Nachdenken", "Dab", "Zombie"};
    public static final float[][][] PRESETS = {
            {{0, 0, 0}, {0, 0, 0}, {0, 0, -3}, {0, 0, 3}, {0, 0, 0}, {0, 0, 0}},
            {{-5, 10, 0}, {0, 0, 0}, {0, 0, -5}, {-150, 0, -20}, {0, 0, 0}, {0, 0, 0}},
            {{-20, 0, 0}, {0, 0, 0}, {-170, 0, 20}, {-170, 0, -20}, {0, 0, -4}, {0, 0, 4}},
            {{0, 0, 0}, {0, 0, 0}, {35, 0, 0}, {-35, 0, 0}, {-30, 0, 0}, {30, 0, 0}},
            {{0, 0, 0}, {0, 0, 0}, {0, 0, -3}, {-140, -45, 0}, {0, 0, 0}, {0, 0, 0}},
            {{15, -20, 5}, {5, 0, 0}, {-45, 40, 0}, {-120, -40, 0}, {0, 0, 0}, {0, 0, 0}},
            {{40, 35, 0}, {5, 10, 0}, {-135, -20, 40}, {-95, -55, 0}, {0, 0, -6}, {0, 0, 4}},
            {{8, 15, 12}, {5, 0, 0}, {-90, 0, 0}, {-90, 0, 0}, {-15, 0, 0}, {15, 0, 0}},
    };
}
