package de.flutlup.novara.social;

import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import de.flutlup.novara.cosmetics.BackendClient;
import de.flutlup.novara.cosmetics.CosmeticsManager;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CompletableFuture;

/**
 * Verbindung zum Granit Launcher: gemeinsames Konto (Coins, Shop, Freunde im Launcher)
 * und Konto-Wechsel aus dem Spiel heraus.
 */
public final class Bridge {
    private Bridge() {}

    public record Account(String uuid, String name, boolean active) {}

    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(2)).build();

    /** Ordner des Launchers (%APPDATA%\.novara). */
    public static Path home() {
        String p = System.getProperty("granit.home");
        if (p != null && !p.isBlank()) return Path.of(p);
        String os = System.getProperty("os.name", "").toLowerCase();
        String appdata = System.getenv("APPDATA");
        if (os.contains("win") && appdata != null) return Path.of(appdata, ".novara");
        return Path.of(System.getProperty("user.home"), ".novara");
    }

    /** Laeuft das Spiel ueber den Granit Launcher (eigener Start)? */
    public static boolean launcherRunning() {
        return Files.exists(home().resolve("granit-bridge.json"));
    }

    /** Granit-Sitzung fuer den Launcher hinterlegen, damit er Coins, Shop und Freunde zeigen kann. */
    public static void writeSession() {
        try {
            String token = CosmeticsManager.token();
            if (token == null) return;
            JsonObject o = new JsonObject();
            o.addProperty("token", token);
            o.addProperty("name", Platform.playerName());
            o.addProperty("uuid", Platform.playerUuid());
            o.addProperty("backend", BackendClient.base());
            o.addProperty("at", System.currentTimeMillis());
            Path dir = home();
            Files.createDirectories(dir);
            Path tmp = dir.resolve("granit-session.json.tmp");
            Files.writeString(tmp, o.toString(), StandardCharsets.UTF_8);
            Files.move(tmp, dir.resolve("granit-session.json"), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
        } catch (Exception ignored) {}
    }

    private static JsonObject bridgeInfo() throws Exception {
        Path f = home().resolve("granit-bridge.json");
        if (!Files.exists(f)) throw new RuntimeException("Der Granit Launcher läuft nicht");
        return JsonParser.parseString(Files.readString(f)).getAsJsonObject();
    }

    private static HttpRequest.Builder req(String path) throws Exception {
        JsonObject b = bridgeInfo();
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + b.get("port").getAsInt() + path))
                .timeout(Duration.ofSeconds(4))
                .header("X-Granit", b.get("secret").getAsString());
    }

    /** Im Launcher angemeldete Konten. */
    public static CompletableFuture<List<Account>> accounts() {
        try {
            return HTTP.sendAsync(req("/accounts").GET().build(), HttpResponse.BodyHandlers.ofString()).thenApply(r -> {
                if (r.statusCode() != 200) throw new RuntimeException("Launcher antwortet nicht (" + r.statusCode() + ")");
                List<Account> list = new ArrayList<>();
                JsonObject o = JsonParser.parseString(r.body()).getAsJsonObject();
                for (JsonElement e : o.getAsJsonArray("accounts")) {
                    JsonObject a = e.getAsJsonObject();
                    list.add(new Account(a.get("uuid").getAsString(), a.get("name").getAsString(), a.has("active") && a.get("active").getAsBoolean()));
                }
                return list;
            });
        } catch (Exception e) {
            return CompletableFuture.failedFuture(e);
        }
    }

    /** Konto wechseln: der Launcher startet das Spiel mit dem anderen Konto neu. */
    public static CompletableFuture<String> switchTo(String uuid) {
        try {
            JsonObject b = new JsonObject();
            b.addProperty("uuid", uuid);
            HttpRequest r = req("/switch").header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(b.toString())).build();
            return HTTP.sendAsync(r, HttpResponse.BodyHandlers.ofString()).thenApply(res -> {
                JsonObject o = JsonParser.parseString(res.body()).getAsJsonObject();
                if (res.statusCode() != 200) throw new RuntimeException(o.has("error") ? o.get("error").getAsString() : "Fehler " + res.statusCode());
                return o.has("message") ? o.get("message").getAsString() : "Spiel wird neu gestartet …";
            });
        } catch (Exception e) {
            return CompletableFuture.failedFuture(e);
        }
    }

    /** Launcher-Fenster nach vorne holen (z. B. um ein neues Konto hinzuzufuegen). */
    public static void showLauncher(String page) {
        try {
            JsonObject b = new JsonObject();
            b.addProperty("page", page);
            HTTP.sendAsync(req("/show").header("Content-Type", "application/json").POST(HttpRequest.BodyPublishers.ofString(b.toString())).build(), HttpResponse.BodyHandlers.discarding());
        } catch (Exception ignored) {}
    }
}
