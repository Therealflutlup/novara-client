package de.flutlup.novara.cosmetics;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import de.flutlup.novara.config.ConfigManager;

import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;

/** Kleiner HTTP-Client fuer das Novara-Backend. Alles laeuft asynchron. */
public final class BackendClient {
    private static final HttpClient HTTP = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(5))
            .followRedirects(HttpClient.Redirect.NORMAL)
            .build();

    private BackendClient() {}

    public static String base() {
        String b = ConfigManager.backendUrl == null ? "" : ConfigManager.backendUrl.trim();
        while (b.endsWith("/")) b = b.substring(0, b.length() - 1);
        return b;
    }

    private static HttpRequest.Builder req(String path, String token) {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(base() + path))
                .timeout(Duration.ofSeconds(10))
                .header("User-Agent", "NovaraClient/1.0");
        if (token != null) b.header("Authorization", "Bearer " + token);
        return b;
    }

    public static CompletableFuture<JsonObject> get(String path, String token) {
        return HTTP.sendAsync(req(path, token).GET().build(), HttpResponse.BodyHandlers.ofString())
                .thenApply(BackendClient::parse);
    }

    public static CompletableFuture<JsonObject> post(String path, JsonObject body, String token) {
        HttpRequest r = req(path, token)
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(body.toString()))
                .build();
        return HTTP.sendAsync(r, HttpResponse.BodyHandlers.ofString()).thenApply(BackendClient::parse);
    }

    public static CompletableFuture<InputStream> download(String path) {
        return HTTP.sendAsync(req(path, null).GET().build(), HttpResponse.BodyHandlers.ofInputStream())
                .thenApply(r -> {
                    if (r.statusCode() != 200) throw new RuntimeException("HTTP " + r.statusCode());
                    return r.body();
                });
    }

    /** Rohe Bytes hochladen (Fotos/Clips), Antwort als JSON. */
    public static CompletableFuture<JsonObject> postBytes(String path, byte[] body, String token) {
        HttpRequest r = req(path, token)
                .timeout(Duration.ofSeconds(60))
                .header("Content-Type", "application/octet-stream")
                .POST(HttpRequest.BodyPublishers.ofByteArray(body))
                .build();
        return HTTP.sendAsync(r, HttpResponse.BodyHandlers.ofString()).thenApply(BackendClient::parse);
    }

    /** Rohe Bytes mit Anmeldung laden. */
    public static CompletableFuture<byte[]> getBytes(String path, String token) {
        return HTTP.sendAsync(req(path, token).timeout(Duration.ofSeconds(30)).GET().build(), HttpResponse.BodyHandlers.ofByteArray())
                .thenApply(r -> {
                    if (r.statusCode() != 200) throw new RuntimeException("HTTP " + r.statusCode());
                    return r.body();
                });
    }

    private static JsonObject parse(HttpResponse<String> r) {
        if (r.statusCode() >= 400) {
            String msg = r.body();
            try { msg = JsonParser.parseString(r.body()).getAsJsonObject().get("error").getAsString(); } catch (Exception ignored) {}
            throw new RuntimeException(msg + " (HTTP " + r.statusCode() + ")");
        }
        return JsonParser.parseString(r.body()).getAsJsonObject();
    }
}
