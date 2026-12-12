package de.flutlup.novara.emote;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import de.flutlup.novara.cosmetics.BackendClient;
import de.flutlup.novara.cosmetics.CosmeticsManager;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import net.minecraft.ChatFormatting;
import net.minecraft.client.CameraType;
import net.minecraft.client.Minecraft;
import net.minecraft.client.gui.components.toasts.SystemToast;
import net.minecraft.network.chat.Component;

/** Coins, Emote-Shop und laufende Emotes aller Granit-Spieler. */
public final class EmoteManager {
    public record ShopEntry(String id, String name, int price, boolean owned) {}
    private record Running(String id, long startedAt) {}

    public static volatile int coins = -1;
    public static volatile boolean admin;
    private static final List<ShopEntry> SHOP = new ArrayList<>();
    private static final Map<UUID, Running> RUNNING = new ConcurrentHashMap<>();
    private static final Minecraft mc = Minecraft.getInstance();
    private static long lastBroadcast;
    private static int tick;
    private static boolean polling;
    private static CameraType before;
    private static double sx, sz;

    private EmoteManager() {}

    public static void onLogin(JsonObject res) {
        if (res.has("coins")) coins = res.get("coins").getAsInt();
        admin = res.has("admin") && res.get("admin").getAsBoolean();
        int bonus = res.has("dailyBonus") ? res.get("dailyBonus").getAsInt() : 0;
        if (bonus > 0) mc.execute(() -> toast("Tagesbonus!", "+" + bonus + " Coins"));
        refreshShop(null);
    }

    public static synchronized List<ShopEntry> shop() { return new ArrayList<>(SHOP); }

    public static void refreshShop(Runnable done) {
        String t = CosmeticsManager.token();
        if (t == null) return;
        BackendClient.get("/api/shop", t).thenAccept(res -> {
            synchronized (EmoteManager.class) {
                SHOP.clear();
                for (JsonElement e : res.getAsJsonArray("emotes")) {
                    JsonObject o = e.getAsJsonObject();
                    SHOP.add(new ShopEntry(o.get("id").getAsString(), o.get("name").getAsString(), o.get("price").getAsInt(), o.get("owned").getAsBoolean()));
                }
            }
            coins = res.get("coins").getAsInt();
            admin = res.get("admin").getAsBoolean();
            if (done != null) mc.execute(done);
        }).exceptionally(e -> null);
    }

    public static void buy(String id, Consumer<String> result) {
        JsonObject b = new JsonObject();
        b.addProperty("id", id);
        BackendClient.post("/api/shop/buy", b, CosmeticsManager.token()).thenAccept(res -> {
            coins = res.get("coins").getAsInt();
            refreshShop(() -> result.accept(null));
        }).exceptionally(e -> {
            Throwable c = e.getCause() != null ? e.getCause() : e;
            mc.execute(() -> result.accept(c.getMessage()));
            return null;
        });
    }

    /** Eigenes Emote starten (alle Granit-Spieler sehen es). */
    public static void play(String id) {
        if (mc.player == null || !Emotes.ALL.containsKey(id)) return;
        RUNNING.put(mc.player.getUUID(), new Running(id, System.currentTimeMillis()));
        sx = mc.player.getX(); sz = mc.player.getZ();
        if (before == null) before = mc.options.getCameraType();
        mc.options.setCameraType(CameraType.THIRD_PERSON_FRONT);
        JsonObject b = new JsonObject();
        b.addProperty("id", id);
        if (CosmeticsManager.token() != null) BackendClient.post("/api/emote", b, CosmeticsManager.token()).exceptionally(e -> null);
    }

    public static void stopOwn() {
        if (mc.player == null) return;
        if (RUNNING.remove(mc.player.getUUID()) != null && CosmeticsManager.token() != null) {
            JsonObject b = new JsonObject();
            b.addProperty("id", "");
            BackendClient.post("/api/emote", b, CosmeticsManager.token()).exceptionally(e -> null);
        }
        restorePerspective();
    }

    private static void restorePerspective() {
        if (before != null) { mc.options.setCameraType(before); before = null; }
    }

    /** Laufendes Emote eines Spielers: [id, Sekunden] oder null. */
    public static Object[] active(UUID id) {
        Running r = RUNNING.get(id);
        if (r == null) return null;
        Emotes.Def d = Emotes.ALL.get(r.id());
        float t = (System.currentTimeMillis() - r.startedAt()) / 1000f;
        if (d == null || t > d.seconds()) { RUNNING.remove(id); return null; }
        return new Object[]{r.id(), t};
    }

    public static void tick() {
        if (mc.player == null) { RUNNING.clear(); return; }
        tick++;
        // eigenes Emote: Bewegung bricht ab, Ende stellt die Kamera zurueck
        Running own = RUNNING.get(mc.player.getUUID());
        if (own != null) {
            double dx = mc.player.getX() - sx, dz = mc.player.getZ() - sz;
            if (dx * dx + dz * dz > 0.04 || mc.options.keyJump.isDown() || mc.options.keyAttack.isDown()) stopOwn();
            else if (active(mc.player.getUUID()) == null) restorePerspective();
        } else if (before != null) restorePerspective();

        if (tick % 40 == 0 && !polling && CosmeticsManager.getStatus() == CosmeticsManager.Status.CONNECTED) {
            polling = true;
            BackendClient.get("/api/live", null).thenAccept(res -> {
                long now = System.currentTimeMillis();
                UUID self = mc.player != null ? mc.player.getUUID() : null;
                JsonObject em = res.getAsJsonObject("emotes");
                for (var e : em.entrySet()) {
                    UUID id;
                    try { id = UUID.fromString(e.getKey()); } catch (Exception ex) { continue; }
                    if (id.equals(self)) continue;
                    JsonObject o = e.getValue().getAsJsonObject();
                    String eid = o.get("id").getAsString();
                    long start = now - o.get("ago").getAsLong();
                    Running cur = RUNNING.get(id);
                    if (cur == null || !cur.id().equals(eid) || Math.abs(cur.startedAt() - start) > 3000) RUNNING.put(id, new Running(eid, start));
                }
                for (UUID id : RUNNING.keySet()) if (!id.equals(self) && !em.has(id.toString())) RUNNING.remove(id);
                if (res.has("broadcast") && res.get("broadcast").isJsonObject()) {
                    JsonObject b = res.getAsJsonObject("broadcast");
                    long bid = b.get("id").getAsLong();
                    if (bid != lastBroadcast) {
                        boolean first = lastBroadcast == 0 && now - bid > 30000;
                        lastBroadcast = bid;
                        if (!first) {
                            String text = b.get("text").getAsString();
                            mc.execute(() -> {
                                toast("Durchsage", text);
                                if (mc.player != null) mc.player.displayClientMessage(Component.literal("[Granit] ").withStyle(ChatFormatting.GOLD).append(Component.literal(text).withStyle(ChatFormatting.WHITE)), false);
                            });
                        }
                    }
                }
            }).whenComplete((r, e) -> polling = false);
        }
    }

    public static void toast(String title, String text) {
        SystemToast.add(mc.getToastManager(), SystemToast.SystemToastId.PERIODIC_NOTIFICATION, Component.literal(title), Component.literal(text));
    }
}
