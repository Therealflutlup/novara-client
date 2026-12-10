package de.flutlup.novara.discord;

import com.google.gson.JsonObject;
import de.flutlup.novara.NovaraClient;

import java.io.IOException;
import java.io.RandomAccessFile;
import java.net.StandardProtocolFamily;
import java.net.UnixDomainSocketAddress;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.channels.SocketChannel;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

/** Minimaler Discord-Rich-Presence-Client (lokale IPC-Verbindung zu Discord), laeuft in einem eigenen Thread. */
public final class DiscordRpc {
    public static final String CLIENT_ID = "1580684416861347973";

    private static volatile JsonObject activity;
    private static volatile boolean dirty = true;
    private static volatile boolean running;
    private static Thread thread;

    private DiscordRpc() {}

    public static boolean configured() { return CLIENT_ID.matches("\\d+"); }

    public static void setActivity(JsonObject a) {
        activity = a;
        dirty = true;
    }

    public static synchronized void start() {
        if (running || !configured()) return;
        running = true;
        thread = new Thread(DiscordRpc::loop, "Novara-Discord");
        thread.setDaemon(true);
        thread.start();
    }

    public static synchronized void stop() {
        running = false;
        if (thread != null) thread.interrupt();
    }

    private interface Pipe {
        void write(byte[] b) throws IOException;
        int read(byte[] b) throws IOException; // -1 = nichts da
        void close();
    }

    private static Pipe open() {
        boolean win = System.getProperty("os.name", "").toLowerCase().contains("win");
        for (int i = 0; i < 10; i++) {
            try {
                if (win) {
                    RandomAccessFile f = new RandomAccessFile("\\\\.\\pipe\\discord-ipc-" + i, "rw");
                    return new Pipe() {
                        public void write(byte[] b) throws IOException { f.write(b); }
                        // Bei Windows-Pipes liefert length() die Zahl der wartenden Bytes – so blockiert read() nie
                        public int read(byte[] b) throws IOException { long n = f.length(); return n > 0 ? f.read(b, 0, (int) Math.min(b.length, n)) : -1; }
                        public void close() { try { f.close(); } catch (IOException ignored) {} }
                    };
                }
                String dir = System.getenv("XDG_RUNTIME_DIR");
                if (dir == null) dir = System.getenv("TMPDIR");
                if (dir == null) dir = "/tmp";
                Path p = Path.of(dir, "discord-ipc-" + i);
                if (!Files.exists(p)) continue;
                SocketChannel ch = SocketChannel.open(StandardProtocolFamily.UNIX);
                ch.connect(UnixDomainSocketAddress.of(p));
                ch.configureBlocking(false);
                return new Pipe() {
                    public void write(byte[] b) throws IOException { ByteBuffer bb = ByteBuffer.wrap(b); while (bb.hasRemaining()) ch.write(bb); }
                    public int read(byte[] b) throws IOException { return ch.read(ByteBuffer.wrap(b)); }
                    public void close() { try { ch.close(); } catch (IOException ignored) {} }
                };
            } catch (Exception ignored) {
            }
        }
        return null;
    }

    private static byte[] frame(int op, JsonObject o) {
        byte[] json = o.toString().getBytes(StandardCharsets.UTF_8);
        ByteBuffer b = ByteBuffer.allocate(8 + json.length).order(ByteOrder.LITTLE_ENDIAN);
        b.putInt(op).putInt(json.length).put(json);
        return b.array();
    }

    private static void loop() {
        long pid = ProcessHandle.current().pid();
        while (running) {
            Pipe pipe = open();
            if (pipe == null) { sleep(15000); continue; }
            try {
                JsonObject hs = new JsonObject();
                hs.addProperty("v", 1);
                hs.addProperty("client_id", CLIENT_ID);
                pipe.write(frame(0, hs));
                sleep(800);
                dirty = true;
                byte[] sink = new byte[4096];
                long lastSend = 0;
                while (running) {
                    // Antworten von Discord abholen, damit der Puffer nicht volllaeuft
                    while (pipe.read(sink) > 0) { /* verwerfen */ }
                    long now = System.currentTimeMillis();
                    if (dirty && now - lastSend > 4000) { // Discord erlaubt nur wenige Updates pro Minute
                        dirty = false;
                        lastSend = now;
                        JsonObject args = new JsonObject();
                        args.addProperty("pid", pid);
                        if (activity != null) args.add("activity", activity);
                        JsonObject cmd = new JsonObject();
                        cmd.addProperty("cmd", "SET_ACTIVITY");
                        cmd.add("args", args);
                        cmd.addProperty("nonce", Long.toString(now));
                        pipe.write(frame(1, cmd));
                    }
                    sleep(1000);
                }
            } catch (Exception e) {
                NovaraClient.LOGGER.debug("[Novara] Discord-Verbindung getrennt: {}", e.toString());
            } finally {
                pipe.close();
            }
            sleep(10000);
        }
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException ignored) { Thread.currentThread().interrupt(); }
    }
}
