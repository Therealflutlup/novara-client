package de.flutlup.novara.social;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import de.flutlup.novara.cosmetics.BackendClient;
import de.flutlup.novara.cosmetics.CosmeticsManager;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;

/**
 * Granit-Chat: globaler Raum ("global") und Privatchats mit Freunden (uuid).
 * Gleicher Chat wie im Launcher. Reines Java, in allen Versionen gleich.
 */
public final class Chat {
    private Chat() {}

    /** Angehaengtes Foto/Clip (frames 1 = Foto). */
    public record Att(String id, int frames, int fps, int w, int h) { public boolean clip() { return frames > 1; } }

    public record Msg(long id, String from, String name, String text, long at, String to, String role, boolean mine, Att media) {
        public String conv() { return "global".equals(to) ? "global" : mine ? to : from; }
        /** Kurztext fuer Listen/Benachrichtigungen. */
        public String preview() {
            String tag = media == null ? "" : media.clip() ? "[Clip] " : "[Foto] ";
            return (tag + (text == null ? "" : text)).trim();
        }
    }

    private static final Map<String, List<Msg>> msgs = new HashMap<>();
    private static final Map<String, Integer> unread = new HashMap<>();
    private static final Set<String> loading = new HashSet<>();
    private static volatile long seq;
    private static volatile boolean polling;
    private static volatile String muted;
    private static int tick;
    /** Welche Unterhaltung gerade im Chat-Fenster offen ist (dann zaehlt nichts als ungelesen). */
    public static volatile String openConv;

    public static synchronized List<Msg> messages(String conv) {
        List<Msg> l = msgs.get(conv);
        return l == null ? List.of() : new ArrayList<>(l);
    }
    public static synchronized boolean loaded(String conv) { return msgs.containsKey(conv); }
    public static synchronized int unread(String conv) { return unread.getOrDefault(conv, 0); }
    public static synchronized int unreadTotal() { int n = 0; for (int v : unread.values()) n += v; return n; }
    public static synchronized void markRead(String conv) { unread.remove(conv); }
    public static String muted() { return muted; }

    public static synchronized Msg last(String conv) {
        List<Msg> l = msgs.get(conv);
        return l == null || l.isEmpty() ? null : l.get(l.size() - 1);
    }

    /** Vom Spiel-Tick: alle 3 s (Chat offen) bzw. 6 s nach neuen Nachrichten fragen. */
    public static void tick() {
        if (!Granit.connected()) return;
        tick++;
        int every = openConv != null ? 60 : 120;
        if (tick % every == 0) poll();
    }

    public static void load(String conv) {
        String t = CosmeticsManager.token();
        if (t == null) return;
        synchronized (Chat.class) { if (!loading.add(conv)) return; }
        BackendClient.get("/api/chat/history?with=" + URLEncoder.encode(conv, StandardCharsets.UTF_8), t).thenAccept(res -> {
            List<Msg> l = parse(res);
            synchronized (Chat.class) {
                msgs.put(conv, new CopyOnWriteArrayList<>(l));
                loading.remove(conv);
                if (seq == 0 && res.has("seq")) seq = res.get("seq").getAsLong();
            }
        }).exceptionally(e -> { synchronized (Chat.class) { loading.remove(conv); } return null; });
        BackendClient.get("/api/chat/conversations", t).thenAccept(res -> {
            muted = res.has("muted") && !res.get("muted").isJsonNull() ? res.get("muted").getAsString() : null;
        }).exceptionally(e -> null);
    }

    private static void poll() {
        String t = CosmeticsManager.token();
        if (t == null || polling) return;
        polling = true;
        long since = seq;
        BackendClient.get("/api/chat/poll?since=" + since, t).thenAccept(res -> {
            List<Msg> fresh = parse(res);
            List<Msg> notifyList = new ArrayList<>();
            synchronized (Chat.class) {
                if (since == 0) { seq = res.has("seq") ? res.get("seq").getAsLong() : 1; return; }
                for (Msg m : fresh) {
                    if (m.id() <= seq) continue;
                    seq = Math.max(seq, m.id());
                    add(m);
                    if (!m.mine() && !m.conv().equals(openConv)) {
                        unread.merge(m.conv(), 1, Integer::sum);
                        if (!"global".equals(m.conv())) notifyList.add(m);
                    }
                }
                if (res.has("removed")) {
                    Set<Long> gone = new HashSet<>();
                    for (JsonElement e : res.getAsJsonArray("removed")) gone.add(e.getAsLong());
                    if (!gone.isEmpty()) for (List<Msg> l : msgs.values()) l.removeIf(m -> gone.contains(m.id()));
                }
                if (res.has("seq")) seq = Math.max(seq, res.get("seq").getAsLong());
            }
            for (Msg m : notifyList) Granit.notify("Nachricht von " + m.name(), m.preview().length() > 60 ? m.preview().substring(0, 60) + " …" : m.preview());
        }).whenComplete((r, e) -> polling = false);
    }

    private static synchronized void add(Msg m) {
        List<Msg> l = msgs.get(m.conv());
        if (l == null) return; // noch nicht geladen -> kommt beim Oeffnen mit
        for (Msg x : l) if (x.id() == m.id()) return;
        l.add(m);
        if (l.size() > 200) l.remove(0);
    }

    public static void send(String conv, String text, Consumer<String> result) { send(conv, text, null, result); }

    public static void send(String conv, String text, String mediaId, Consumer<String> result) {
        String t = CosmeticsManager.token();
        if (t == null) { result.accept("Nicht mit Granit verbunden"); return; }
        JsonObject b = new JsonObject();
        b.addProperty("text", text);
        b.addProperty("to", conv);
        if (mediaId != null) b.addProperty("media", mediaId);
        BackendClient.post("/api/chat/send", b, t).thenAccept(res -> {
            if (res.has("message")) {
                Msg m = one(res.getAsJsonObject("message"));
                synchronized (Chat.class) { add(m); }
            }
            Platform.runOnMain(() -> result.accept(null));
        }).exceptionally(e -> {
            Throwable c = e.getCause() != null ? e.getCause() : e;
            String raw = c.getMessage() == null ? "Fehler" : c.getMessage().replaceAll(" \\(HTTP \\d+\\)$", "");
            if (raw.startsWith("Du bist im Chat stumm")) muted = raw;
            Platform.runOnMain(() -> result.accept(raw));
            return null;
        });
    }

    private static List<Msg> parse(JsonObject res) {
        List<Msg> l = new ArrayList<>();
        if (res != null && res.has("messages")) for (JsonElement e : res.getAsJsonArray("messages")) l.add(one(e.getAsJsonObject()));
        return l;
    }

    private static Msg one(JsonObject o) {
        String to = Granit.str(o, "to");
        return new Msg(o.get("id").getAsLong(), Granit.str(o, "from"), Granit.str(o, "name"), o.has("text") ? o.get("text").getAsString() : "",
                o.has("at") ? o.get("at").getAsLong() : 0, to == null ? "global" : to, Granit.str(o, "role"), Granit.bool(o, "mine"), att(o));
    }

    private static Att att(JsonObject o) {
        if (!o.has("media") || !o.get("media").isJsonObject()) return null;
        JsonObject m = o.getAsJsonObject("media");
        String id = Granit.str(m, "id");
        if (id == null || !id.matches("[0-9a-f]{32}")) return null;
        return new Att(id, num(m, "frames", 1), num(m, "fps", 0), num(m, "w", 16), num(m, "h", 9));
    }

    private static int num(JsonObject o, String k, int def) {
        try { return o.has(k) && !o.get(k).isJsonNull() ? o.get(k).getAsInt() : def; } catch (Exception e) { return def; }
    }
}
