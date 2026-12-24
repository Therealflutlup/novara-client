package de.flutlup.novara.social;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

/**
 * Musik vom PC (Spotify, YouTube, …): der Granit Launcher liest die Windows-Mediensteuerung
 * aus und stellt sie unter http://127.0.0.1:47619 bereit. Wird nur abgefragt, solange das HUD an ist.
 */
public final class MediaLink {
    private MediaLink() {}
    public static final int PORT = 47619;
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(1)).build();

    public static volatile boolean available = false;
    public static volatile String title = "", artist = "", app = "";
    public static volatile boolean playing = false;
    public static volatile long posMs = 0, durMs = 0, at = 0;
    public static volatile String coverId = null;
    public static volatile byte[] cover = null;
    private static volatile long lastPoll = 0;
    private static volatile boolean busy = false;

    /** Vom HUD jeden Frame aufrufen – fragt hoechstens einmal pro Sekunde ab. */
    public static void tick() {
        long now = System.currentTimeMillis();
        if (busy || now - lastPoll < 1000) return;
        lastPoll = now;
        busy = true;
        HTTP.sendAsync(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + PORT + "/media")).timeout(Duration.ofSeconds(2)).GET().build(),
                HttpResponse.BodyHandlers.ofString()).whenComplete((r, e) -> {
            try {
                if (e != null || r.statusCode() != 200) { available = false; return; }
                JsonObject o = JsonParser.parseString(r.body()).getAsJsonObject();
                available = o.has("title") && !o.get("title").isJsonNull() && !o.get("title").getAsString().isEmpty();
                title = str(o, "title"); artist = str(o, "artist"); app = str(o, "app");
                playing = o.has("playing") && o.get("playing").getAsBoolean();
                posMs = o.has("pos") ? o.get("pos").getAsLong() : 0;
                durMs = o.has("dur") ? o.get("dur").getAsLong() : 0;
                at = System.currentTimeMillis();
                String cid = o.has("coverId") && !o.get("coverId").isJsonNull() ? o.get("coverId").getAsString() : null;
                if (cid == null) { coverId = null; cover = null; }
                else if (!cid.equals(coverId)) fetchCover(cid);
            } catch (Exception ex) {
                available = false;
            } finally { busy = false; }
        });
    }

    private static void fetchCover(String cid) {
        HTTP.sendAsync(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + PORT + "/media/cover")).timeout(Duration.ofSeconds(3)).GET().build(),
                HttpResponse.BodyHandlers.ofByteArray()).thenAccept(r -> {
            if (r.statusCode() == 200 && r.body().length > 8) { cover = r.body(); coverId = cid; }
        });
    }

    /** Aktuelle Position, waehrend der Wiedergabe weitergezaehlt. */
    public static long position() {
        long p = posMs + (playing ? System.currentTimeMillis() - at : 0);
        return durMs > 0 ? Math.min(p, durMs) : p;
    }

    public static void command(String cmd) {
        HTTP.sendAsync(HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + PORT + "/media/" + cmd)).timeout(Duration.ofSeconds(3))
                .POST(HttpRequest.BodyPublishers.noBody()).build(), HttpResponse.BodyHandlers.discarding());
        lastPoll = 0;
    }

    private static String str(JsonObject o, String k) { return o.has(k) && !o.get(k).isJsonNull() ? o.get(k).getAsString() : ""; }

    public static String time(long ms) { long s = ms / 1000; return (s / 60) + ":" + String.format("%02d", s % 60); }
}
