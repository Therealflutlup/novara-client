package de.flutlup.novara.social;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import de.flutlup.novara.cosmetics.BackendClient;
import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.emote.EmoteManager;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Consumer;

/**
 * Granit-Konto: Coins, VIP, Rolle, Tagesbelohnungen, Shop, Freunde.
 * Reines Java (ohne Minecraft-Klassen), damit es in allen Versionen gleich ist.
 */
public final class Granit {
    private Granit() {}

    public record Item(String category, String id, String name, String glyph, int price, boolean owned, boolean vipOnly, boolean equipped, boolean animated) {}
    public record Category(String id, String name, List<Item> items) {}
    public record Friend(String uuid, String name, boolean online, String server, String icon, String roleName, boolean vip, long lastSeen,
                         String presence, String status, String worldName, String worldVersion, int worldPlayers, String worldDesc, boolean worldServer) {
        public boolean inLauncher() { return "launcher".equals(presence); }
        public boolean hostsWorld() { return worldName != null; }
    }
    public record Person(String uuid, String name) {}
    public record TeamUser(String uuid, String name, int coins, boolean online, String role, String roleName, boolean vip, boolean vipLifetime, String discord) {}

    // ---- Kontostand ----
    public static volatile int coins = -1;
    public static volatile boolean vip, vipLifetime;
    public static volatile long vipUntil;
    public static volatile int vip30Price = 5000, vipLifetimePrice = 50000;
    public static volatile String role, roleName;
    public static volatile Set<String> perms = Set.of();
    public static volatile String icon = "pickaxe", iconGlyph = "⛏";
    public static volatile String hatColor, wingsColor, petName;
    public static volatile boolean showServer = true;
    public static volatile List<String> colors = List.of();
    public static volatile boolean dailyClaimed;
    public static volatile int dailyStreak, dailyNext = 1;
    public static volatile int[] dailyRewards = {100, 150, 200, 250, 300, 400, 750};
    /** Extra je Kalendertag (null = nur Coins): Emote, Cosmetic, VIP, Box. */
    public static volatile String[] dailyExtras = {null, "Emote", null, "Box", "Cosmetic", "VIP", "Box"};
    /** Was es heute gab (nach dem Abholen). */
    public static volatile String dailyLastText;
    /** Creator, den der Spieler unterstuetzt (null = keiner). */
    public static volatile String creatorCode, creatorName;
    public static volatile int creatorDiscount;
    private static final Set<String> worldHosts = new HashSet<>();
    public static volatile long onlineProgressMs, onlineStepMs = 30 * 60 * 1000L;
    public static volatile long onlineSyncedAt = System.currentTimeMillis();
    public static volatile int onlineReward = 100;
    public static volatile int friendRequests;
    public static volatile boolean loaded;

    // ---- Listen ----
    private static volatile List<Category> shop = List.of();
    private static volatile List<Friend> friends = List.of();
    private static volatile List<Person> incoming = List.of(), outgoing = List.of();
    private static volatile List<TeamUser> team = List.of();
    private static final Set<String> onlineFriends = new HashSet<>();
    private static boolean friendsKnown;
    private static int tick;

    public static List<Category> shop() { return shop; }
    public static List<Friend> friends() { return friends; }
    public static List<Person> incoming() { return incoming; }
    public static List<Person> outgoing() { return outgoing; }
    public static List<TeamUser> team() { return team; }

    public static boolean can(String perm) { return perms.contains(perm); }
    public static boolean isTeam() { return role != null; }
    public static boolean connected() { return CosmeticsManager.token() != null && CosmeticsManager.getStatus() == CosmeticsManager.Status.CONNECTED; }

    public static String coinsText() {
        int c = coins >= 0 ? coins : Math.max(0, EmoteManager.coins);
        return String.format(Locale.GERMANY, "%,d", c);
    }

    /** Restzeit bis zu den naechsten Online-Coins (lokal weitergezaehlt). */
    public static long nextCoinsInMs() {
        long done = onlineProgressMs + (System.currentTimeMillis() - onlineSyncedAt);
        return Math.max(0, onlineStepMs - done);
    }

    public static String vipText() {
        if (!vip) return "Kein VIP";
        if (vipLifetime) return "VIP auf Lebenszeit";
        long days = Math.max(0, (vipUntil - System.currentTimeMillis()) / 86_400_000L);
        return "VIP noch " + days + (days == 1 ? " Tag" : " Tage");
    }

    // ------------------------------------------------------------------
    // Laden
    // ------------------------------------------------------------------

    /** Nach der Anmeldung (Antwort von /api/login) und bei /api/me. */
    private static void applyCreator(JsonObject o) {
        if (!o.has("creator")) return;
        if (o.get("creator").isJsonObject()) {
            JsonObject c = o.getAsJsonObject("creator");
            creatorCode = str(c, "code"); creatorName = str(c, "name");
            creatorDiscount = c.has("discount") ? c.get("discount").getAsInt() : 0;
        } else { creatorCode = null; creatorName = null; creatorDiscount = 0; }
    }

    public static void setCreator(String code, Consumer<String> result) {
        JsonObject b = new JsonObject();
        if (code == null || code.isBlank()) b.add("code", com.google.gson.JsonNull.INSTANCE); else b.addProperty("code", code.trim().toUpperCase(java.util.Locale.ROOT));
        post("/api/me/creator", b, res -> { applyCreator(res); refreshShop(null); }, result);
    }

    /** Eingeschaltete Erweiterungen (nur VIP & Team), z. B. "phone", "stand3d". */
    public static volatile Set<String> extensions = new HashSet<>();
    public static boolean ext(String id) { return extensions.contains(id); }

    public static void apply(JsonObject o) {
        applyCreator(o);
        if (o.has("extensions") && o.get("extensions").isJsonObject()) {
            JsonObject x = o.getAsJsonObject("extensions");
            Set<String> on = new HashSet<>();
            if (x.has("enabled") && x.get("enabled").isJsonArray()) for (JsonElement e : x.getAsJsonArray("enabled")) on.add(e.getAsString());
            extensions = on;
        }
        if (o.has("coins")) { coins = o.get("coins").getAsInt(); EmoteManager.coins = coins; }
        if (o.has("vip") && o.get("vip").isJsonObject()) {
            JsonObject v = o.getAsJsonObject("vip");
            vip = bool(v, "active");
            vipLifetime = bool(v, "lifetime");
            vipUntil = v.has("until") && !v.get("until").isJsonNull() ? v.get("until").getAsLong() : 0;
            if (v.has("prices")) {
                JsonObject p = v.getAsJsonObject("prices");
                if (p.has("30d")) vip30Price = p.get("30d").getAsInt();
                if (p.has("lifetime")) vipLifetimePrice = p.get("lifetime").getAsInt();
            }
        }
        if (o.has("role")) { role = str(o, "role"); roleName = str(o, "roleName"); }
        if (o.has("perms") && o.get("perms").isJsonArray()) {
            Set<String> p = new HashSet<>();
            for (JsonElement e : o.getAsJsonArray("perms")) p.add(e.getAsString());
            perms = p;
            EmoteManager.admin = !p.isEmpty();
        }
        if (o.has("icon")) icon = str(o, "icon");
        if (o.has("iconGlyph")) iconGlyph = str(o, "iconGlyph");
        if (o.has("custom") && o.get("custom").isJsonObject()) {
            JsonObject c = o.getAsJsonObject("custom");
            hatColor = str(c, "hatColor"); wingsColor = str(c, "wingsColor"); petName = str(c, "petName");
        }
        if (o.has("showServer")) showServer = o.get("showServer").getAsBoolean();
        if (o.has("colors") && o.get("colors").isJsonArray()) {
            List<String> l = new ArrayList<>();
            for (JsonElement e : o.getAsJsonArray("colors")) l.add(e.getAsString());
            colors = l;
        }
        if (o.has("daily") && o.get("daily").isJsonObject()) applyDaily(o.getAsJsonObject("daily"));
        if (o.has("online") && o.get("online").isJsonObject()) {
            JsonObject on = o.getAsJsonObject("online");
            if (on.has("stepMs")) onlineStepMs = on.get("stepMs").getAsLong();
            if (on.has("progressMs")) { onlineProgressMs = on.get("progressMs").getAsLong(); onlineSyncedAt = System.currentTimeMillis(); }
            if (on.has("reward")) onlineReward = on.get("reward").getAsInt();
        }
        if (o.has("friendRequests")) friendRequests = o.get("friendRequests").getAsInt();
        loaded = true;
    }

    private static void applyDaily(JsonObject d) {
        dailyClaimed = bool(d, "claimedToday");
        if (d.has("streak")) dailyStreak = d.get("streak").getAsInt();
        if (d.has("nextDay")) dailyNext = d.get("nextDay").getAsInt();
        if (d.has("rewards")) {
            JsonArray a = d.getAsJsonArray("rewards");
            int[] r = new int[a.size()];
            for (int i = 0; i < r.length; i++) r[i] = a.get(i).getAsInt();
            dailyRewards = r;
        }
        if (d.has("plan") && d.get("plan").isJsonArray()) {
            JsonArray a = d.getAsJsonArray("plan");
            String[] ex = new String[a.size()];
            for (int i = 0; i < ex.length; i++) {
                JsonObject o = a.get(i).getAsJsonObject();
                String e = o.has("extra") && !o.get("extra").isJsonNull() ? o.get("extra").getAsString() : null;
                ex[i] = e == null ? null : switch (e) {
                    case "emote" -> "Emote";
                    case "cosmetic" -> "Cosmetic";
                    case "vip" -> "VIP";
                    case "mystery" -> "Box";
                    case "random" -> "Zufall";
                    default -> "Extra";
                };
            }
            dailyExtras = ex;
        }
        dailyLastText = null;
        if (dailyClaimed && d.has("last") && d.get("last").isJsonObject()) {
            JsonObject l = d.getAsJsonObject("last");
            if (l.has("text")) dailyLastText = l.get("text").getAsString();
        }
    }

    public static String extra(int day) {
        String[] e = dailyExtras;
        return day >= 1 && day <= e.length ? e[day - 1] : null;
    }

    /** Nach dem Heartbeat (jede Minute). */
    public static void onHeartbeat(JsonObject res) {
        if (res.has("coins")) { coins = res.get("coins").getAsInt(); EmoteManager.coins = coins; }
        if (res.has("progressMs")) { onlineProgressMs = res.get("progressMs").getAsLong(); onlineSyncedAt = System.currentTimeMillis(); }
        if (res.has("stepMs") && res.get("stepMs").getAsLong() > 0) onlineStepMs = res.get("stepMs").getAsLong();
        int earned = res.has("earned") ? res.get("earned").getAsInt() : 0;
        if (earned > 0) notify("Online-Belohnung", "+" + earned + " Coins fürs Spielen");
    }

    public static void onLogin(JsonObject res) {
        apply(res);
        refreshShop(null);
        refreshFriends(null);
        Bridge.writeSession();
        if (!dailyClaimed) notify("Tagesbelohnung bereit", "Menü → Belohnungen: +" + reward(dailyNext) + " Coins" + (extra(dailyNext) != null ? " + " + extra(dailyNext) : ""));
    }

    public static int reward(int day) {
        int[] r = dailyRewards;
        return day >= 1 && day <= r.length ? r[day - 1] : 0;
    }

    /** Wird vom Spiel-Tick aufgerufen. */
    public static void tick() {
        Chat.tick();
        if (!connected()) return;
        tick++;
        if (tick % 600 == 0) refreshFriends(null); // alle 30 Sekunden
        if (tick % 200 == 0 && WorldShare.hosting()) WorldShare.reportPlayers(Math.max(0, Platform.worldPlayers() - 1));
    }

    public static void refreshMe(Runnable done) {
        String t = CosmeticsManager.token();
        if (t == null) return;
        BackendClient.get("/api/me", t).thenAccept(res -> { apply(res); run(done); }).exceptionally(e -> null);
    }

    public static void refreshShop(Runnable done) {
        String t = CosmeticsManager.token();
        if (t == null) return;
        BackendClient.get("/api/shop", t).thenAccept(res -> {
            applyCreator(res);
            if (res.has("coins")) { coins = res.get("coins").getAsInt(); EmoteManager.coins = coins; }
            List<Category> cats = new ArrayList<>();
            if (res.has("categories")) {
                for (JsonElement ce : res.getAsJsonArray("categories")) {
                    JsonObject c = ce.getAsJsonObject();
                    String cid = c.get("id").getAsString();
                    List<Item> items = new ArrayList<>();
                    for (JsonElement ie : c.getAsJsonArray("items")) {
                        JsonObject i = ie.getAsJsonObject();
                        items.add(new Item(cid, i.get("id").getAsString(), i.get("name").getAsString(), str(i, "glyph"),
                                i.has("price") ? i.get("price").getAsInt() : 0, bool(i, "owned"), bool(i, "vipOnly"), bool(i, "equipped"), bool(i, "animated")));
                    }
                    cats.add(new Category(cid, c.get("name").getAsString(), items));
                }
            }
            shop = cats;
            if (res.has("vip") && res.get("vip").isJsonObject()) { JsonObject w = new JsonObject(); w.add("vip", res.get("vip")); apply(w); }
            run(done);
        }).exceptionally(e -> null);
        EmoteManager.refreshShop(null);
    }

    // ------------------------------------------------------------------
    // Aktionen (Ergebnis: null = ok, sonst Fehlertext)
    // ------------------------------------------------------------------

    public static void buy(String category, String id, Consumer<String> result) {
        JsonObject b = new JsonObject();
        b.addProperty("category", category);
        b.addProperty("id", id);
        post("/api/shop/buy", b, res -> {
            if (res.has("coins")) { coins = res.get("coins").getAsInt(); EmoteManager.coins = coins; }
            refreshShop(null);
            refreshMe(null);
        }, result);
    }

    /** Gekauftes anlegen: Emotes haben keinen Platz, Logos gehen ans Nametag. */
    public static void equip(Item item, Consumer<String> result) {
        String slot = switch (item.category()) {
            case "capes" -> "cape";
            case "hats" -> "hat";
            case "wings" -> "wings";
            case "pets" -> "pet";
            case "auras" -> "aura";
            case "trails" -> "trail";
            default -> null;
        };
        if (item.category().equals("icons")) { setIcon(item.id(), result); return; }
        if (slot == null) { result.accept(null); return; }
        String value = item.equipped() ? "" : item.id();
        CosmeticsManager.select(slot, value);
        // Shop-Anzeige sofort aktualisieren
        markEquipped(item.category(), value);
        result.accept(null);
    }

    private static void markEquipped(String category, String id) {
        List<Category> next = new ArrayList<>();
        for (Category c : shop) {
            if (!c.id().equals(category)) { next.add(c); continue; }
            List<Item> items = new ArrayList<>();
            for (Item i : c.items()) items.add(new Item(i.category(), i.id(), i.name(), i.glyph(), i.price(), i.owned(), i.vipOnly(), i.id().equals(id), i.animated()));
            next.add(new Category(c.id(), c.name(), items));
        }
        shop = next;
    }

    public static void setIcon(String id, Consumer<String> result) {
        JsonObject b = new JsonObject();
        b.addProperty("icon", id);
        post("/api/me/icon", b, res -> {
            icon = id;
            if (res.has("iconGlyph")) iconGlyph = res.get("iconGlyph").getAsString();
            markEquipped("icons", id);
            CosmeticsManager.refreshSelf();
        }, result);
    }

    public static void setCustom(String key, String value, Consumer<String> result) {
        JsonObject b = new JsonObject();
        if (key.equals("showServer")) b.addProperty(key, Boolean.parseBoolean(value)); else b.addProperty(key, value == null ? "" : value);
        post("/api/me/custom", b, res -> {
            if (res.has("custom")) {
                JsonObject c = res.getAsJsonObject("custom");
                hatColor = str(c, "hatColor"); wingsColor = str(c, "wingsColor"); petName = str(c, "petName");
            }
            if (res.has("showServer")) showServer = res.get("showServer").getAsBoolean();
            CosmeticsManager.refreshSelf();
        }, result);
    }

    public static void claimDaily(Consumer<String> result) {
        post("/api/daily/claim", new JsonObject(), res -> {
            if (res.has("coins")) { coins = res.get("coins").getAsInt(); EmoteManager.coins = coins; }
            if (res.has("daily")) applyDaily(res.getAsJsonObject("daily"));
            int amount = res.has("amount") ? res.get("amount").getAsInt() : 0;
            String text = res.has("text") ? res.get("text").getAsString() : "+" + amount + " Coins";
            dailyLastText = text;
            notify("Tagesbelohnung – Tag " + (res.has("day") ? res.get("day").getAsInt() : "?"), text);
            // Emote, Cosmetic oder VIP koennen dazugekommen sein
            if (res.has("items") && res.getAsJsonArray("items").size() > 1) {
                EmoteManager.refreshShop(null);
                refreshShop(null);
                refreshMe(null);
            }
        }, result);
    }

    // ---- Freunde ----
    public static void refreshFriends(Runnable done) {
        String t = CosmeticsManager.token();
        if (t == null) return;
        BackendClient.get("/api/friends", t).thenAccept(res -> {
            List<Friend> list = new ArrayList<>();
            Set<String> nowOnline = new HashSet<>();
            for (JsonElement e : res.getAsJsonArray("friends")) {
                JsonObject f = e.getAsJsonObject();
                JsonObject w = f.has("world") && f.get("world").isJsonObject() ? f.getAsJsonObject("world") : null;
                Friend fr = new Friend(str(f, "uuid"), str(f, "name"), bool(f, "online"), str(f, "server"), str(f, "icon"), str(f, "roleName"), bool(f, "vip"),
                        f.has("lastSeen") && !f.get("lastSeen").isJsonNull() ? f.get("lastSeen").getAsLong() : 0,
                        str(f, "presence"), str(f, "status"), w == null ? null : str(w, "world"),
                        w == null || str(w, "version") == null || str(w, "version").isEmpty() ? null : str(w, "version"),
                        w != null && w.has("players") ? w.get("players").getAsInt() : 0,
                        w == null ? null : str(w, "desc"), w != null && bool(w, "server"));
                list.add(fr);
                if (fr.online()) nowOnline.add(fr.uuid());
            }
            List<Person> in = people(res, "incoming"), out = people(res, "outgoing");
            // Benachrichtigungen: Freund kommt online, neue Anfrage
            if (friendsKnown) {
                for (Friend f : list) if (f.online() && !onlineFriends.contains(f.uuid())) notify("Freund online", f.name() + (f.server() != null ? " spielt auf " + f.server() : f.inLauncher() ? " hat den Launcher offen" : " ist jetzt online"));
                for (Friend f : list) if (f.hostsWorld() && !worldHosts.contains(f.uuid())) notify("Welt geöffnet", f.name() + " hat „" + f.worldName() + "“ für Freunde geöffnet – Menü → Freunde");
                synchronized (worldHosts) { worldHosts.clear(); for (Friend f : list) if (f.hostsWorld()) worldHosts.add(f.uuid()); }
                if (in.size() > incoming.size()) notify("Freundschaftsanfrage", in.get(in.size() - 1).name() + " möchte dein Freund sein");
            }
            synchronized (onlineFriends) { onlineFriends.clear(); onlineFriends.addAll(nowOnline); }
            friendsKnown = true;
            friends = list; incoming = in; outgoing = out;
            friendRequests = in.size();
            run(done);
        }).exceptionally(e -> null);
    }

    public static void friendAction(String action, String nameOrUuid, Consumer<String> result) {
        JsonObject b = new JsonObject();
        b.addProperty(nameOrUuid.length() > 16 ? "uuid" : "name", nameOrUuid);
        post("/api/friends/" + action, b, res -> refreshFriends(null), result);
    }

    // ---- Team ----
    public static void refreshTeam(Runnable done) {
        String t = CosmeticsManager.token();
        if (t == null) return;
        BackendClient.get("/api/admin/users", t).thenAccept(res -> {
            List<TeamUser> list = new ArrayList<>();
            for (JsonElement e : res.getAsJsonArray("users")) {
                JsonObject u = e.getAsJsonObject();
                list.add(new TeamUser(str(u, "uuid"), str(u, "name"), u.get("coins").getAsInt(), bool(u, "online"), str(u, "role"), str(u, "roleName"),
                        bool(u, "vip"), bool(u, "vipLifetime"), str(u, "discord")));
            }
            team = list;
            run(done);
        }).exceptionally(e -> null);
    }

    public static void team(String path, JsonObject body, Consumer<String> result) {
        post("/api/admin/" + path, body, res -> refreshTeam(null), result);
    }

    // ------------------------------------------------------------------

    private static void post(String path, JsonObject body, Consumer<JsonObject> ok, Consumer<String> result) {
        String t = CosmeticsManager.token();
        if (t == null) { result.accept("Nicht mit Granit verbunden"); return; }
        BackendClient.post(path, body, t).thenAccept(res -> {
            ok.accept(res);
            Platform.runOnMain(() -> result.accept(null));
        }).exceptionally(e -> {
            Throwable c = e.getCause() != null ? e.getCause() : e;
            String raw = c.getMessage() == null ? "Fehler" : c.getMessage().replaceAll(" \\(HTTP \\d+\\)$", "");
            // Anmeldung abgelaufen (z. B. vom Launcher ersetzt): neu verbinden statt nur zu meckern
            boolean expired = raw.startsWith("Nicht angemeldet");
            if (expired) CosmeticsManager.connect();
            String msg = expired ? "Verbindung zu Granit wurde erneuert – bitte gleich nochmal versuchen" : raw;
            Platform.runOnMain(() -> result.accept(msg));
            return null;
        });
    }

    private static List<Person> people(JsonObject res, String key) {
        List<Person> l = new ArrayList<>();
        if (res.has(key)) for (JsonElement e : res.getAsJsonArray(key)) { JsonObject p = e.getAsJsonObject(); l.add(new Person(str(p, "uuid"), str(p, "name"))); }
        return l;
    }

    private static void run(Runnable r) { if (r != null) Platform.runOnMain(r); }

    public static void notify(String title, String text) { Platform.runOnMain(() -> EmoteManager.toast(title, text)); }

    static String str(JsonObject o, String k) {
        if (o == null || !o.has(k) || o.get(k).isJsonNull()) return null;
        String v = o.get(k).getAsString();
        return v.isEmpty() ? null : v;
    }

    static boolean bool(JsonObject o, String k) { return o.has(k) && !o.get(k).isJsonNull() && o.get(k).getAsBoolean(); }
}
