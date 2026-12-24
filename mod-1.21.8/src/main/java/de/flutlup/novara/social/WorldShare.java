package de.flutlup.novara.social;

import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import de.flutlup.novara.cosmetics.BackendClient;
import de.flutlup.novara.cosmetics.CosmeticsManager;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;

/**
 * Einzelspielerwelt fuer Freunde oeffnen – ohne Portfreigabe.
 * Die Welt wird im LAN geoeffnet, das Granit-Backend leitet die Verbindungen der Freunde weiter.
 */
public final class WorldShare {
    private WorldShare() {}

    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();

    // ---- Gastgeber ----
    private static volatile WebSocket control;
    private static volatile int lanPort = -1;
    private static volatile String worldName;
    private static volatile long openedAt;

    public static boolean hosting() { return control != null && lanPort > 0; }
    public static String hostedWorld() { return worldName; }
    public static long openedAt() { return openedAt; }

    private static String wsBase() {
        String b = BackendClient.base();
        return (b.startsWith("https://") ? "wss://" + b.substring(8) : b.startsWith("http://") ? "ws://" + b.substring(7) : b);
    }
    private static String enc(String s) { return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8); }

    /** Oeffnet die aktuelle Welt fuer Freunde. Muss im Spiel-Thread aufgerufen werden. */
    public static void open(java.util.function.Consumer<String> result) {
        String token = CosmeticsManager.token();
        if (token == null) { result.accept("Nicht mit Granit verbunden"); return; }
        if (!Platform.canHostWorld()) { result.accept("Das geht nur in einer Einzelspielerwelt"); return; }
        int port = Platform.openWorldToLan();
        if (port <= 0) { result.accept("Welt konnte nicht geöffnet werden"); return; }
        lanPort = port;
        worldName = Platform.worldName();
        String url = wsBase() + "/api/relay/host?world=" + enc(worldName) + "&version=" + enc(Platform.mcVersion());
        HTTP.newWebSocketBuilder().header("Authorization", "Bearer " + token).connectTimeout(Duration.ofSeconds(10))
                .buildAsync(URI.create(url), new HostListener())
                .whenComplete((ws, err) -> {
                    if (err != null) {
                        lanPort = -1;
                        Platform.runOnMain(() -> result.accept("Granit-Dienst nicht erreichbar"));
                        return;
                    }
                    control = ws;
                    openedAt = System.currentTimeMillis();
                    Platform.runOnMain(() -> result.accept(null));
                    Granit.refreshFriends(null);
                });
    }

    /** Freigabe beenden (die LAN-Welt selbst bleibt bis zum Verlassen offen). */
    public static void close() {
        WebSocket w = control;
        control = null;
        lanPort = -1;
        if (w != null) w.sendClose(WebSocket.NORMAL_CLOSURE, "bye");
    }

    /** Beim Verlassen der Welt aufrufen. */
    public static void onWorldLeft() { if (control != null) close(); }

    /** Spielerzahl an das Backend melden (fuer die Anzeige bei Freunden). */
    public static void reportPlayers(int count) {
        WebSocket w = control;
        if (w != null) w.sendText("{\"type\":\"players\",\"count\":" + count + "}", true);
    }

    private static final class HostListener implements WebSocket.Listener {
        private final StringBuilder text = new StringBuilder();

        @Override public void onOpen(WebSocket ws) { ws.request(1); }

        @Override
        public CompletionStage<?> onText(WebSocket ws, CharSequence data, boolean last) {
            text.append(data);
            if (last) {
                String msg = text.toString();
                text.setLength(0);
                try {
                    JsonObject o = JsonParser.parseString(msg).getAsJsonObject();
                    if ("conn".equals(Granit.str(o, "type"))) accept(Granit.str(o, "id"), Granit.str(o, "guest"));
                } catch (Exception ignored) {}
            }
            ws.request(1);
            return null;
        }

        @Override
        public CompletionStage<?> onClose(WebSocket ws, int code, String reason) {
            if (control == ws) { control = null; lanPort = -1; Granit.notify("Welt-Freigabe", "Verbindung zu Granit getrennt – Freunde können nicht mehr beitreten"); }
            return null;
        }

        @Override
        public void onError(WebSocket ws, Throwable error) {
            if (control == ws) { control = null; lanPort = -1; }
        }
    }

    /** Ein Freund kommt: Verbindung zur eigenen LAN-Welt aufbauen und durchreichen. */
    private static void accept(String id, String guest) {
        String token = CosmeticsManager.token();
        int port = lanPort;
        if (id == null || token == null || port <= 0) return;
        Thread t = new Thread(() -> {
            try {
                Socket local = new Socket(InetAddress.getLoopbackAddress(), port);
                local.setTcpNoDelay(true);
                bridge(local, wsBase() + "/api/relay/accept?id=" + enc(id), token);
                if (guest != null) Granit.notify("Welt-Freigabe", guest + " betritt deine Welt");
            } catch (Exception e) {
                Granit.notify("Welt-Freigabe", "Verbindung von " + (guest == null ? "einem Freund" : guest) + " fehlgeschlagen");
            }
        }, "Granit-Welt-Gast");
        t.setDaemon(true);
        t.start();
    }

    // ---- Freund (Beitreten) ----

    /** Einer geoeffneten Welt eines Freundes beitreten. */
    public static void join(String hostUuid, String hostName, java.util.function.Consumer<String> result) {
        String token = CosmeticsManager.token();
        if (token == null) { result.accept("Nicht mit Granit verbunden"); return; }
        try {
            // Lokaler Eingang, mit dem sich Minecraft verbindet; jede Verbindung wird ueber Granit weitergeleitet
            ServerSocket in = new ServerSocket(0, 4, InetAddress.getLoopbackAddress());
            in.setSoTimeout(60_000);
            Thread t = new Thread(() -> {
                try (in) {
                    long until = System.currentTimeMillis() + 60_000;
                    while (System.currentTimeMillis() < until) {
                        Socket s = in.accept();
                        s.setTcpNoDelay(true);
                        Thread b = new Thread(() -> {
                            try { bridge(s, wsBase() + "/api/relay/join?host=" + enc(hostUuid), token); }
                            catch (Exception e) {
                                try { s.close(); } catch (IOException ignored) {}
                                Granit.notify("Welt beitreten", "Die Welt von " + hostName + " ist nicht mehr offen");
                            }
                        }, "Granit-Welt-Beitritt");
                        b.setDaemon(true);
                        b.start();
                    }
                } catch (IOException ignored) {}
            }, "Granit-Welt-Eingang");
            t.setDaemon(true);
            t.start();
            result.accept(null);
            Platform.joinServer("127.0.0.1:" + in.getLocalPort());
        } catch (IOException e) {
            result.accept("Konnte keinen lokalen Port öffnen");
        }
    }

    // ---- Gemeinsam: TCP <-> WebSocket ----
    private static void bridge(Socket sock, String url, String token) throws Exception {
        CompletableFuture<Void> done = new CompletableFuture<>();
        OutputStream out = sock.getOutputStream();
        WebSocket ws = HTTP.newWebSocketBuilder().header("Authorization", "Bearer " + token).connectTimeout(Duration.ofSeconds(10))
                .buildAsync(URI.create(url), new WebSocket.Listener() {
                    @Override public void onOpen(WebSocket w) { w.request(1); }

                    @Override
                    public CompletionStage<?> onBinary(WebSocket w, ByteBuffer data, boolean last) {
                        try {
                            byte[] b = new byte[data.remaining()];
                            data.get(b);
                            out.write(b);
                            out.flush();
                        } catch (IOException e) {
                            w.abort();
                            closeQuietly(sock);
                        }
                        w.request(1);
                        return null;
                    }

                    @Override public CompletionStage<?> onClose(WebSocket w, int code, String reason) { closeQuietly(sock); done.complete(null); return null; }
                    @Override public void onError(WebSocket w, Throwable error) { closeQuietly(sock); done.complete(null); }
                }).get(15, java.util.concurrent.TimeUnit.SECONDS);
        // Minecraft -> Granit
        Thread up = new Thread(() -> {
            byte[] buf = new byte[32 * 1024];
            try (InputStream in = sock.getInputStream()) {
                int n;
                while ((n = in.read(buf)) > 0) ws.sendBinary(ByteBuffer.wrap(buf, 0, n).duplicate(), true).join();
            } catch (Exception ignored) {
            } finally {
                try { ws.sendClose(WebSocket.NORMAL_CLOSURE, "").join(); } catch (Exception e) { ws.abort(); }
                closeQuietly(sock);
            }
        }, "Granit-Welt-Daten");
        up.setDaemon(true);
        up.start();
    }

    private static void closeQuietly(Socket s) { try { s.close(); } catch (IOException ignored) {} }
}
