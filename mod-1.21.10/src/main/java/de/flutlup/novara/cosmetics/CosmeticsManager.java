package de.flutlup.novara.cosmetics;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import de.flutlup.novara.NovaraClient;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.PlayerListEntry;
import net.minecraft.client.texture.NativeImage;
import net.minecraft.client.texture.NativeImageBackedTexture;
import net.minecraft.util.Identifier;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Verbindet den Client mit dem Novara-Backend:
 * Anmeldung ueber den offiziellen Mojang-Sessionserver, Online-Status, Capes.
 */
public final class CosmeticsManager {
    public record UserInfo(boolean online, String cape, String hat, String wings, String pet, String aura, String trail, long fetchedAt,
                           String name, String icon, String role, String roleName, boolean vip, String hatColor, String wingsColor, String petName) {
        UserInfo with(String slot, String v) {
            return new UserInfo(online, slot.equals("cape") ? v : cape, slot.equals("hat") ? v : hat, slot.equals("wings") ? v : wings,
                    slot.equals("pet") ? v : pet, slot.equals("aura") ? v : aura, slot.equals("trail") ? v : trail, System.currentTimeMillis(),
                    name, icon, role, roleName, vip, hatColor, wingsColor, petName);
        }
        static UserInfo empty(boolean online, long t) { return new UserInfo(online, null, null, null, null, null, null, t, null, null, null, null, false, null, null, null); }
    }
    public record CapeEntry(String id, String name) {}
    /** Ein Eintrag im Katalog: Typ (cape, hat, wings, pet, aura), ID und Anzeigename. */
    public record CatalogEntry(String slot, String id, String name) {}

    public enum Status { OFFLINE, CONNECTING, CONNECTED, FAILED }

    private static final MinecraftClient mc = MinecraftClient.getInstance();
    private static final Map<UUID, UserInfo> USERS = new ConcurrentHashMap<>();
    private static final Map<String, Identifier[]> TEXTURES = new ConcurrentHashMap<>();
    private static final List<CatalogEntry> CATALOG = new ArrayList<>();
    private static final Set<String> LOADING = ConcurrentHashMap.newKeySet();
    private static final List<CapeEntry> CAPES = new ArrayList<>();

    private static volatile String token;
    private static volatile Status status = Status.OFFLINE;
    private static volatile String statusText = "Nicht verbunden";
    private static volatile int onlineCount;
    private static int tickCounter;
    private static long lastAuthTry;
    private static int quickRetries;
    private static boolean queryRunning;

    private CosmeticsManager() {}

    public static Status getStatus() { return status; }
    public static String token() { return token; }
    public static String getStatusText() { return statusText; }
    public static int getOnlineCount() { return onlineCount; }
    public static synchronized List<CapeEntry> getCapes() { return new ArrayList<>(CAPES); }
    public static synchronized List<CatalogEntry> getCatalog() { return new ArrayList<>(CATALOG); }

    public static UserInfo getInfo(UUID id) {
        UserInfo u = USERS.get(id);
        return u != null && u.online() ? u : null;
    }

    // ---------------- Anmeldung ----------------

    public static void connect() {
        if (status == Status.CONNECTING) return;
        lastAuthTry = System.currentTimeMillis();
        status = Status.CONNECTING;
        statusText = "Verbinde …";
        BackendClient.get("/api/challenge", null).thenCompose(ch -> {
            String serverId = ch.get("serverId").getAsString();
            var session = mc.getSession();
            UUID id = session.getUuidOrNull();
            if (id == null) throw new RuntimeException("Kein Microsoft-Konto angemeldet");
            try {
                // Gleicher Vorgang wie beim Betreten eines Servers: beweist dem Backend, dass das Konto echt ist.
                mc.getApiServices().sessionService().joinServer(id, session.getAccessToken(), serverId);
            } catch (Exception e) {
                throw new RuntimeException("Mojang-Anmeldung fehlgeschlagen: " + e.getMessage());
            }
            JsonObject body = new JsonObject();
            body.addProperty("username", session.getUsername());
            body.addProperty("serverId", serverId);
            return BackendClient.post("/api/login", body, null);
        }).thenAccept(res -> {
            token = res.get("token").getAsString();
            de.flutlup.novara.emote.EmoteManager.onLogin(res);
            de.flutlup.novara.social.Granit.onLogin(res);
            status = Status.CONNECTED;
            quickRetries = 0;
            statusText = "Verbunden";
            USERS.clear();
            refreshCapeList();
            queryNow();
        }).exceptionally(err -> {
            status = Status.FAILED;
            Throwable c = err.getCause() != null ? err.getCause() : err;
            statusText = "Fehler: " + c.getMessage();
            NovaraClient.LOGGER.warn("[Granit] Backend nicht erreichbar: {}", c.getMessage());
            // Launcher und Spiel melden sich manchmal gleichzeitig bei Mojang an -> eine Pruefung schlaegt fehl.
            // Dann kurz (zufaellig versetzt) nochmal versuchen statt 30 Sekunden zu warten.
            if (quickRetries < 3) {
                quickRetries++;
                long delay = 1500L + (long) (Math.random() * 2500) * quickRetries;
                java.util.concurrent.CompletableFuture.delayedExecutor(delay, java.util.concurrent.TimeUnit.MILLISECONDS)
                        .execute(() -> mc.execute(() -> { if (status == Status.FAILED) connect(); }));
            }
            return null;
        });
    }

    public static void refreshCapeList() {
        BackendClient.get("/api/capes", null).thenAccept(res -> {
            List<CapeEntry> list = new ArrayList<>();
            for (JsonElement e : res.getAsJsonArray("capes")) {
                JsonObject o = e.getAsJsonObject();
                list.add(new CapeEntry(o.get("id").getAsString(), o.get("name").getAsString()));
            }
            synchronized (CosmeticsManager.class) {
                CAPES.clear();
                CAPES.addAll(list);
            }
            for (CapeEntry c : list) getCapeTexture(c.id()); // Vorschau laden
        }).exceptionally(e -> null);
        java.util.UUID self = mc.getSession().getUuidOrNull();
        BackendClient.get("/api/catalog" + (self != null ? "?uuid=" + self : ""), null).thenAccept(res -> {
            List<CatalogEntry> list = new ArrayList<>();
            for (String slot : new String[]{"hat", "wings", "pet", "aura", "trail"}) {
                String key = slot.equals("wings") ? "wings" : slot + "s";
                if (!res.has(key)) continue;
                for (JsonElement e : res.getAsJsonArray(key)) {
                    JsonObject o = e.getAsJsonObject();
                    list.add(new CatalogEntry(slot, o.get("id").getAsString(), o.get("name").getAsString()));
                }
            }
            synchronized (CosmeticsManager.class) {
                CATALOG.clear();
                CATALOG.addAll(list);
            }
        }).exceptionally(e -> null);
    }

    public static void selectCape(String capeId) { select("cape", capeId); }

    /** Cosmetic fuer einen Platz (cape, hat, wings, pet, aura) waehlen; leere ID = ablegen. */
    public static void select(String slot, String id) {
        if (token == null) return;
        String value = id == null ? "" : id;
        JsonObject body = new JsonObject();
        body.addProperty(slot, value);
        BackendClient.post("/api/cosmetics", body, token).thenAccept(res -> {
            if (mc.player == null) return;
            UUID me = mc.player.getUuid();
            UserInfo o = USERS.getOrDefault(me, UserInfo.empty(true, 0));
            USERS.put(me, o.with(slot, value.isEmpty() ? null : value));
        }).exceptionally(e -> {
            Throwable c = e.getCause() != null ? e.getCause() : e;
            de.flutlup.novara.social.Granit.notify("Cosmetics", String.valueOf(c.getMessage()).replaceAll(" \\(HTTP \\d+\\)$", ""));
            return null;
        });
    }

    public static String getOwn(String slot) {
        if (mc.player == null) return null;
        UserInfo u = USERS.get(mc.player.getUuid());
        if (u == null) return null;
        return switch (slot) {
            case "cape" -> u.cape();
            case "hat" -> u.hat();
            case "wings" -> u.wings();
            case "pet" -> u.pet();
            case "aura" -> u.aura();
            case "trail" -> u.trail();
            default -> null;
        };
    }

    // ---------------- Laufender Betrieb ----------------

    public static void tick() {
        if (status == Status.OFFLINE || (status == Status.FAILED && System.currentTimeMillis() - lastAuthTry > 30_000)) {
            connect();
            return;
        }
        if (mc.player == null) return;
        tickCounter++;
        if (status != Status.CONNECTED) return;
        de.flutlup.novara.social.Granit.tick();
        if (tickCounter % 1200 == 0) heartbeat();      // jede Minute
        if (tickCounter % 100 == 0) queryNow();          // alle 5 Sekunden neue Spieler pruefen
    }

    private static void heartbeat() {
        JsonObject hb = new JsonObject();
        String srv = de.flutlup.novara.social.Granit.showServer ? de.flutlup.novara.social.Platform.currentServer() : null;
        hb.addProperty("server", srv == null ? "" : srv);
        BackendClient.post("/api/heartbeat", hb, token).thenAccept(res -> {
            de.flutlup.novara.social.Granit.onHeartbeat(res);
            if (res.has("online")) onlineCount = res.get("online").getAsInt();
            if (res.has("coins")) de.flutlup.novara.emote.EmoteManager.coins = res.get("coins").getAsInt();
        }).exceptionally(e -> {
            status = Status.FAILED;
            statusText = "Verbindung verloren";
            return null;
        });
    }

    private static void queryNow() {
        if (queryRunning || mc.getNetworkHandler() == null) return;
        long now = System.currentTimeMillis();
        JsonArray uuids = new JsonArray();
        for (PlayerListEntry e : mc.getNetworkHandler().getPlayerList()) {
            UUID id = e.getProfile().id();
            UserInfo info = USERS.get(id);
            if (info == null || now - info.fetchedAt() > 60_000) uuids.add(id.toString());
            if (uuids.size() >= 200) break;
        }
        if (uuids.isEmpty()) return;
        queryRunning = true;
        JsonObject body = new JsonObject();
        body.add("uuids", uuids);
        BackendClient.post("/api/users", body, token).thenAccept(res -> {
            long t = System.currentTimeMillis();
            JsonObject users = res.getAsJsonObject("users");
            for (JsonElement e : uuids) {
                String key = e.getAsString();
                UUID id = UUID.fromString(key);
                if (users.has(key)) {
                    JsonObject u = users.getAsJsonObject(key);
                    USERS.put(id, new UserInfo(u.get("online").getAsBoolean(), str(u, "cape"), str(u, "hat"),
                            str(u, "wings"), str(u, "pet"), str(u, "aura"), str(u, "trail"), t,
                            str(u, "name"), str(u, "icon"), str(u, "role"), str(u, "roleName"), u.has("vip") && u.get("vip").getAsBoolean(),
                            str(u, "hatColor"), str(u, "wingsColor"), str(u, "petName")));
                    PlushManager.put(id, u.get("plushes"));
                    PlushManager.putBelt(id, u.get("belt"));
                } else {
                    USERS.put(id, UserInfo.empty(false, t));
                    PlushManager.put(id, null);
                    PlushManager.putBelt(id, null);
                }
            }
            if (res.has("online")) onlineCount = res.get("online").getAsInt();
            if (res.has("coins")) de.flutlup.novara.emote.EmoteManager.coins = res.get("coins").getAsInt();
        }).whenComplete((r, e) -> queryRunning = false);
    }

    private static String str(JsonObject o, String k) {
        if (!o.has(k) || o.get(k).isJsonNull()) return null;
        String v = o.get(k).getAsString();
        return v.isEmpty() ? null : v;
    }

    /** Eigene Anzeige (Logo, Farben) sofort neu laden. */
    public static void refreshSelf() {
        if (mc.player == null) return;
        UserInfo u = USERS.get(mc.player.getUuid());
        if (u != null) USERS.put(mc.player.getUuid(), new UserInfo(u.online(), u.cape(), u.hat(), u.wings(), u.pet(), u.aura(), u.trail(), 0,
                u.name(), u.icon(), u.role(), u.roleName(), u.vip(), u.hatColor(), u.wingsColor(), u.petName()));
        mc.execute(CosmeticsManager::queryNow);
    }

    public static void onDisconnect() { USERS.clear(); }

    // ---------------- Abfragen fuer Mixins ----------------

    public static boolean isNovaraUser(UUID id) {
        UserInfo u = USERS.get(id);
        return u != null && u.online();
    }

    public static Identifier getCape(UUID id) {
        UserInfo u = USERS.get(id);
        if (u == null || !u.online() || u.cape() == null || u.cape().isEmpty()) return null;
        return getCapeTexture(u.cape());
    }

    /** Liefert die (bei animierten Capes: aktuelle) Textur eines Capes; laedt sie bei Bedarf im Hintergrund. */
    public static Identifier getCapeTexture(String capeId) {
        Identifier[] frames = TEXTURES.get(capeId);
        if (frames != null) {
            if (frames.length == 1) return frames[0];
            return frames[(int) ((System.currentTimeMillis() / 100) % frames.length)];
        }
        if (!capeId.matches("[a-z0-9_\\-]+") || !LOADING.add(capeId)) return null;
        BackendClient.download("/capes/" + capeId + ".png").thenAccept(in -> {
            try (InputStream stream = in) {
                NativeImage img = NativeImage.read(stream);
                mc.execute(() -> registerCape(capeId, img));
            } catch (Exception e) {
                NovaraClient.LOGGER.warn("[Granit] Cape {} konnte nicht geladen werden", capeId);
            }
        }).exceptionally(e -> null);
        return null;
    }

    /** Hoehere Bilder (64x32 * n) werden als Animation mit n Bildern behandelt. */
    public static Identifier registerImage(String path, NativeImage img) {
        Identifier tex = Identifier.of("novara", path);
        mc.getTextureManager().registerTexture(tex, new NativeImageBackedTexture(() -> "granit_model", img));
        return tex;
    }

    private static void registerCape(String capeId, NativeImage img) {
        int w = img.getWidth(), frameH = Math.max(1, w / 2);
        int count = Math.max(1, img.getHeight() / frameH);
        if (count == 1) {
            Identifier tex = Identifier.of("novara", "capes/" + capeId);
            mc.getTextureManager().registerTexture(tex, new NativeImageBackedTexture(() -> "granit_cape", img));
            TEXTURES.put(capeId, new Identifier[]{tex});
            return;
        }
        Identifier[] frames = new Identifier[count];
        for (int f = 0; f < count; f++) {
            NativeImage frame = new NativeImage(w, frameH, true);
            for (int y = 0; y < frameH; y++) {
                for (int x = 0; x < w; x++) frame.setColorArgb(x, y, img.getColorArgb(x, f * frameH + y));
            }
            Identifier tex = Identifier.of("novara", "capes/" + capeId + "/" + f);
            mc.getTextureManager().registerTexture(tex, new NativeImageBackedTexture(() -> "granit_cape", frame));
            frames[f] = tex;
        }
        img.close();
        TEXTURES.put(capeId, frames);
    }

    // ---- Skins fuer Ruestungsstaender ----
    private static final java.util.Map<String, Identifier> SKINS = new java.util.concurrent.ConcurrentHashMap<>();
    private static final java.util.Set<String> SKIN_LOADING = java.util.concurrent.ConcurrentHashMap.newKeySet();

    /** Skin-Textur zu einem Minecraft-Namen (wird bei Bedarf ueber das Granit-Backend geladen). */
    public static Identifier getSkinTexture(String name) {
        if (name == null || !name.matches("[A-Za-z0-9_]{1,16}")) return null;
        String key = name.toLowerCase(java.util.Locale.ROOT);
        Identifier t = SKINS.get(key);
        if (t != null || !SKIN_LOADING.add(key)) return t;
        BackendClient.download("/api/skin/" + name + ".png").thenAccept(in -> {
            try (InputStream stream = in) {
                NativeImage img = NativeImage.read(stream);
                mc.execute(() -> {
                    NativeImage full = img;
                    if (img.getHeight() == 32) { // alte Skins: untere Haelfte ergaenzen
                        full = new NativeImage(64, 64, true);
                        for (int y = 0; y < 32; y++) for (int x = 0; x < 64; x++) full.setColorArgb(x, y, img.getColorArgb(x, y));
                        for (int y = 16; y < 32; y++) for (int x = 0; x < 16; x++) full.setColorArgb(x + 16, y + 32, img.getColorArgb(x, y));
                        for (int y = 16; y < 32; y++) for (int x = 40; x < 56; x++) full.setColorArgb(x - 8, y + 32, img.getColorArgb(x, y));
                        img.close();
                    }
                    Identifier tex = Identifier.of("novara", "stand_skins/" + key);
                    mc.getTextureManager().registerTexture(tex, new NativeImageBackedTexture(() -> "granit_skin", full));
                    SKINS.put(key, tex);
                });
            } catch (Exception e) {
                NovaraClient.LOGGER.warn("[Granit] Skin {} konnte nicht geladen werden", name);
            }
        }).exceptionally(e -> null);
        return null;
    }
}
