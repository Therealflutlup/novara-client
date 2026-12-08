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
    public record UserInfo(boolean online, String cape, long fetchedAt) {}
    public record CapeEntry(String id, String name) {}

    public enum Status { OFFLINE, CONNECTING, CONNECTED, FAILED }

    private static final MinecraftClient mc = MinecraftClient.getInstance();
    private static final Map<UUID, UserInfo> USERS = new ConcurrentHashMap<>();
    private static final Map<String, Identifier> TEXTURES = new ConcurrentHashMap<>();
    private static final Set<String> LOADING = ConcurrentHashMap.newKeySet();
    private static final List<CapeEntry> CAPES = new ArrayList<>();

    private static volatile String token;
    private static volatile Status status = Status.OFFLINE;
    private static volatile String statusText = "Nicht verbunden";
    private static volatile int onlineCount;
    private static int tickCounter;
    private static long lastAuthTry;
    private static boolean queryRunning;

    private CosmeticsManager() {}

    public static Status getStatus() { return status; }
    public static String getStatusText() { return statusText; }
    public static int getOnlineCount() { return onlineCount; }
    public static synchronized List<CapeEntry> getCapes() { return new ArrayList<>(CAPES); }

    // ---------------- Anmeldung ----------------

    public static void connect() {
        if (status == Status.CONNECTING) return;
        lastAuthTry = System.currentTimeMillis();
        status = Status.CONNECTING;
        statusText = "Verbinde mit " + BackendClient.base() + " …";
        BackendClient.get("/api/challenge", null).thenCompose(ch -> {
            String serverId = ch.get("serverId").getAsString();
            var session = mc.getSession();
            UUID id = session.getUuidOrNull();
            if (id == null) throw new RuntimeException("Kein Microsoft-Konto angemeldet");
            try {
                // Gleicher Vorgang wie beim Betreten eines Servers: beweist dem Backend, dass das Konto echt ist.
                mc.getSessionService().joinServer(id, session.getAccessToken(), serverId);
            } catch (Exception e) {
                throw new RuntimeException("Mojang-Anmeldung fehlgeschlagen: " + e.getMessage());
            }
            JsonObject body = new JsonObject();
            body.addProperty("username", session.getUsername());
            body.addProperty("serverId", serverId);
            return BackendClient.post("/api/login", body, null);
        }).thenAccept(res -> {
            token = res.get("token").getAsString();
            status = Status.CONNECTED;
            statusText = "Verbunden";
            USERS.clear();
            refreshCapeList();
            queryNow();
        }).exceptionally(err -> {
            status = Status.FAILED;
            Throwable c = err.getCause() != null ? err.getCause() : err;
            statusText = "Fehler: " + c.getMessage();
            NovaraClient.LOGGER.warn("[Novara] Backend nicht erreichbar: {}", c.getMessage());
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
    }

    public static void selectCape(String capeId) {
        if (token == null) return;
        JsonObject body = new JsonObject();
        body.addProperty("cape", capeId == null ? "" : capeId);
        BackendClient.post("/api/cosmetics", body, token).thenAccept(res -> {
            if (mc.player != null) {
                USERS.put(mc.player.getUuid(), new UserInfo(true, capeId, System.currentTimeMillis()));
            }
        }).exceptionally(e -> null);
    }

    // ---------------- Laufender Betrieb ----------------

    public static void tick() {
        if (mc.player == null) return;
        tickCounter++;
        if (status == Status.OFFLINE || (status == Status.FAILED && System.currentTimeMillis() - lastAuthTry > 120_000)) {
            connect();
            return;
        }
        if (status != Status.CONNECTED) return;
        if (tickCounter % 1200 == 0) heartbeat();      // jede Minute
        if (tickCounter % 100 == 0) queryNow();          // alle 5 Sekunden neue Spieler pruefen
    }

    private static void heartbeat() {
        BackendClient.post("/api/heartbeat", new JsonObject(), token).thenAccept(res -> {
            if (res.has("online")) onlineCount = res.get("online").getAsInt();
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
            UUID id = e.getProfile().getId();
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
                    String cape = u.has("cape") && !u.get("cape").isJsonNull() ? u.get("cape").getAsString() : null;
                    USERS.put(id, new UserInfo(u.get("online").getAsBoolean(), cape, t));
                } else {
                    USERS.put(id, new UserInfo(false, null, t));
                }
            }
            if (res.has("online")) onlineCount = res.get("online").getAsInt();
        }).whenComplete((r, e) -> queryRunning = false);
    }

    public static void onDisconnect() { USERS.clear(); }

    // ---------------- Abfragen fuer Mixins ----------------

    public static boolean isNovaraUser(UUID id) {
        UserInfo u = USERS.get(id);
        return u != null && u.online();
    }

    public static Identifier getCape(UUID id) {
        UserInfo u = USERS.get(id);
        if (u == null || u.cape() == null || u.cape().isEmpty()) return null;
        return getCapeTexture(u.cape());
    }

    /** Liefert die Textur eines Capes; laedt sie bei Bedarf im Hintergrund. */
    public static Identifier getCapeTexture(String capeId) {
        Identifier id = TEXTURES.get(capeId);
        if (id != null) return id;
        if (!capeId.matches("[a-z0-9_\\-]+") || !LOADING.add(capeId)) return null;
        BackendClient.download("/capes/" + capeId + ".png").thenAccept(in -> {
            try (InputStream stream = in) {
                NativeImage img = NativeImage.read(stream);
                mc.execute(() -> {
                    Identifier tex = Identifier.of("novara", "capes/" + capeId);
                    mc.getTextureManager().registerTexture(tex, new NativeImageBackedTexture(img));
                    TEXTURES.put(capeId, tex);
                });
            } catch (Exception e) {
                NovaraClient.LOGGER.warn("[Novara] Cape {} konnte nicht geladen werden", capeId);
            }
        }).exceptionally(e -> null);
        return null;
    }
}
