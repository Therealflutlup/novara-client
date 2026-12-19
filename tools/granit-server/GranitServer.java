import java.io.*;
import java.net.*;
import java.net.http.HttpClient;
import java.net.http.WebSocket;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.*;
import java.util.zip.ZipFile;

/**
 * Granit Server-Verbindung: macht einen lokalen Minecraft-Server (z. B. Paper) fuer deine
 * Granit-Freunde beitretbar – ohne Portfreigabe, ueber den Granit-Dienst.
 * Freunde: ESC -> Granit Client -> Freunde -> bei dir auf "Beitreten".
 */
public class GranitServer {
    static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();
    static final AtomicInteger players = new AtomicInteger();
    static String token, backend, name, version, owner;
    static int port = 25565;
    static volatile WebSocket control;

    public static void main(String[] args) throws Exception {
        System.out.println("== Granit Server-Verbindung ==");
        Path dir = Paths.get(args.length > 0 ? args[0] : ".").toAbsolutePath().normalize();
        readSession();
        readProperties(dir);
        version = detectVersion(dir);
        System.out.println("Konto:   " + owner);
        System.out.println("Server:  " + name + (version.isEmpty() ? "" : " (" + version + ")") + " auf Port " + port);
        System.out.println("Warte, bis der Server gestartet ist ...");
        while (!portOpen()) Thread.sleep(2000);
        System.out.println("Server laeuft. Verbinde mit Granit ...");
        long wait = 3000;
        while (true) {
            CompletableFuture<String> closed = new CompletableFuture<>();
            try {
                String url = wsBase() + "/api/relay/host?world=" + enc(name) + "&version=" + enc(version);
                control = HTTP.newWebSocketBuilder().header("Authorization", "Bearer " + token)
                        .connectTimeout(Duration.ofSeconds(10)).buildAsync(URI.create(url), new HostListener(closed)).get(20, TimeUnit.SECONDS);
                wait = 3000;
                String why = closed.get();
                System.out.println("Verbindung zu Granit getrennt (" + why + ") – neuer Versuch ...");
            } catch (Exception e) {
                Throwable c = e.getCause() != null ? e.getCause() : e;
                String msg = String.valueOf(c.getMessage());
                if (msg.contains("401")) {
                    System.out.println("Granit sagt: nicht angemeldet. Starte einmal Minecraft mit Granit, dann diese Datei neu.");
                    readSessionQuiet();
                } else System.out.println("Granit nicht erreichbar: " + msg);
            }
            if (!portOpen()) { System.out.println("Server ist aus – warte, bis er wieder laeuft ..."); while (!portOpen()) Thread.sleep(3000); }
            Thread.sleep(wait);
            wait = Math.min(wait * 2, 60000);
        }
    }

    // ---- Steuerverbindung ----
    static final class HostListener implements WebSocket.Listener {
        final CompletableFuture<String> closed; final StringBuilder text = new StringBuilder();
        HostListener(CompletableFuture<String> c) { closed = c; }
        @Override public void onOpen(WebSocket ws) { ws.request(1); }
        @Override public CompletionStage<?> onText(WebSocket ws, CharSequence data, boolean last) {
            text.append(data);
            if (last) {
                String m = text.toString(); text.setLength(0);
                String type = field(m, "type");
                if ("ready".equals(type)) {
                    System.out.println();
                    System.out.println("[OK] Fertig! Deine Granit-Freunde koennen jetzt beitreten:");
                    System.out.println("  Im Spiel: ESC > Granit Client > Freunde > bei " + owner + " auf 'Beitreten'.");
                    System.out.println("  (Dieses Fenster offen lassen. Schliessen = Freunde koennen nicht mehr rein.)");
                    System.out.println();
                    sendPlayers();
                } else if ("conn".equals(type)) {
                    String id = field(m, "id"), guest = field(m, "guest");
                    CompletableFuture.runAsync(() -> accept(id, guest));
                }
            }
            ws.request(1);
            return null;
        }
        @Override public CompletionStage<?> onClose(WebSocket ws, int code, String reason) { closed.complete(code + " " + reason); return null; }
        @Override public void onError(WebSocket ws, Throwable e) { closed.complete(String.valueOf(e.getMessage())); }
    }

    static void accept(String id, String guest) {
        try {
            Socket local = new Socket();
            local.connect(new InetSocketAddress("127.0.0.1", port), 5000);
            local.setTcpNoDelay(true);
            System.out.println("+ " + guest + " verbindet sich ...");
            players.incrementAndGet(); sendPlayers();
            bridge(local, wsBase() + "/api/relay/accept?id=" + enc(id), () -> {
                players.decrementAndGet(); sendPlayers();
                System.out.println("- " + guest + " ist weg");
            });
        } catch (Exception e) {
            System.out.println("Verbindung fuer " + guest + " fehlgeschlagen: " + e.getMessage());
        }
    }

    static void sendPlayers() {
        WebSocket w = control;
        if (w != null) try { w.sendText("{\"type\":\"players\",\"count\":" + Math.max(0, players.get()) + "}", true); } catch (Exception ignored) {}
    }

    // ---- TCP <-> WebSocket ----
    static void bridge(Socket sock, String url, Runnable onEnd) throws Exception {
        OutputStream out = sock.getOutputStream();
        Runnable end = new Runnable() { boolean done; public synchronized void run() { if (!done) { done = true; close(sock); onEnd.run(); } } };
        WebSocket ws = HTTP.newWebSocketBuilder().header("Authorization", "Bearer " + token).connectTimeout(Duration.ofSeconds(10))
                .buildAsync(URI.create(url), new WebSocket.Listener() {
                    @Override public void onOpen(WebSocket w) { w.request(1); }
                    @Override public CompletionStage<?> onBinary(WebSocket w, ByteBuffer data, boolean last) {
                        try { byte[] b = new byte[data.remaining()]; data.get(b); out.write(b); out.flush(); }
                        catch (IOException e) { w.abort(); end.run(); }
                        w.request(1);
                        return null;
                    }
                    @Override public CompletionStage<?> onClose(WebSocket w, int code, String reason) { end.run(); return null; }
                    @Override public void onError(WebSocket w, Throwable error) { end.run(); }
                }).get(15, TimeUnit.SECONDS);
        Thread up = new Thread(() -> {
            byte[] buf = new byte[32 * 1024];
            try (InputStream in = sock.getInputStream()) {
                int n;
                while ((n = in.read(buf)) > 0) ws.sendBinary(ByteBuffer.wrap(Arrays.copyOf(buf, n)), true).join();
            } catch (Exception ignored) {
            } finally {
                try { ws.sendClose(WebSocket.NORMAL_CLOSURE, "").join(); } catch (Exception e) { ws.abort(); }
                end.run();
            }
        }, "Granit-Daten");
        up.setDaemon(true);
        up.start();
    }

    // ---- Einstellungen ----
    static Path granitHome() {
        String appdata = System.getenv("APPDATA");
        return appdata != null ? Paths.get(appdata, ".novara") : Paths.get(System.getProperty("user.home"), ".novara");
    }
    static void readSession() {
        if (!readSessionQuiet()) {
            System.out.println("Kein Granit-Konto gefunden. Starte einmal Minecraft mit dem Granit Client (ueber den Launcher)");
            System.out.println("und warte, bis oben \"Verbunden\" steht. Danach diese Datei neu starten.");
            pauseAndExit();
        }
    }
    static boolean readSessionQuiet() {
        try {
            String s = Files.readString(granitHome().resolve("granit-session.json"), StandardCharsets.UTF_8);
            token = field(s, "token"); backend = field(s, "backend"); owner = field(s, "name");
            if (backend == null || backend.isEmpty()) backend = "https://dcl.tailafcfe1.ts.net:8443";
            if (owner == null) owner = "dir";
            return token != null && !token.isEmpty();
        } catch (Exception e) { return false; }
    }
    static void readProperties(Path dir) {
        name = "Paper-Server";
        try (Reader r = Files.newBufferedReader(dir.resolve("server.properties"), StandardCharsets.ISO_8859_1)) {
            Properties p = new Properties(); p.load(r);
            port = Integer.parseInt(p.getProperty("server-port", "25565").trim());
            String motd = p.getProperty("motd", "").replaceAll("(?i)[§&][0-9a-fk-or]", "").replaceAll("\\\\u00A7.", "").trim();
            if (!motd.isEmpty() && !motd.equalsIgnoreCase("A Minecraft Server")) name = motd;
        } catch (Exception e) { System.out.println("(server.properties nicht gelesen – nehme Port 25565)"); }
        if (name.length() > 40) name = name.substring(0, 40);
    }
    static String detectVersion(Path dir) {
        // 1. Eigene Angabe: Datei granit-version.txt (z. B. "1.21.11")
        try { String v = Files.readString(dir.resolve("granit-version.txt")).trim(); if (!v.isEmpty()) return v; } catch (Exception ignored) {}
        // 2. Paper schreibt version_history.json: "... (MC: 1.21.11)"
        try {
            Matcher m = Pattern.compile("MC: ([0-9][0-9.]*)").matcher(Files.readString(dir.resolve("version_history.json")));
            String last = null; while (m.find()) last = m.group(1);
            if (last != null) return last;
        } catch (Exception ignored) {}
        // 3. Paperclip-Jar: META-INF/versions.list
        try (DirectoryStream<Path> ds = Files.newDirectoryStream(dir, "*.jar")) {
            for (Path jar : ds) {
                try (ZipFile z = new ZipFile(jar.toFile())) {
                    var e = z.getEntry("META-INF/versions.list");
                    if (e == null) continue;
                    String txt = new String(z.getInputStream(e).readAllBytes(), StandardCharsets.UTF_8);
                    for (String line : txt.split("\\R")) { String[] f = line.split("\t"); if (f.length >= 2) return f[1].trim(); }
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {}
        return "";
    }

    // ---- kleine Helfer ----
    static boolean portOpen() { try (Socket s = new Socket()) { s.connect(new InetSocketAddress("127.0.0.1", port), 1000); return true; } catch (IOException e) { return false; } }
    static String wsBase() { return backend.startsWith("https://") ? "wss://" + backend.substring(8) : backend.startsWith("http://") ? "ws://" + backend.substring(7) : backend; }
    static String enc(String s) { return URLEncoder.encode(s == null ? "" : s, StandardCharsets.UTF_8); }
    static String field(String json, String key) {
        Matcher m = Pattern.compile("\"" + Pattern.quote(key) + "\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"").matcher(json);
        return m.find() ? m.group(1).replace("\\\"", "\"").replace("\\\\", "\\") : null;
    }
    static void close(Socket s) { try { s.close(); } catch (IOException ignored) {} }
    static void pauseAndExit() { System.out.println("Enter druecken zum Beenden."); try { System.in.read(); } catch (IOException ignored) {} System.exit(1); }
}
