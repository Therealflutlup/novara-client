package de.flutlup.novara.social;

import de.flutlup.novara.cosmetics.BackendClient;
import de.flutlup.novara.cosmetics.CosmeticsManager;

import javax.imageio.IIOImage;
import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.MemoryCacheImageOutputStream;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

/**
 * Fotos & Clips aus dem Spiel fuer den Granit-Chat.
 * Reines Java (in allen Minecraft-Versionen gleich): Filter, JPEG, Hochladen, Laden.
 * Das Abgreifen des Bildes und die Texturen macht {@code gui.MediaTex} je Version.
 */
public final class Media {
    private Media() {}

    public record Img(int[] px, int w, int h) {}

    public static final String[] FILTERS = {"Normal", "Schwarzweiß", "Vintage"};
    public static final int PHOTO_W = 1280;
    public static final int CLIP_W = 427;
    public static final int CLIP_FPS = 10;
    public static final int CLIP_SECONDS = 6;

    private static final ExecutorService WORK = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "Granit-Media");
        t.setDaemon(true);
        return t;
    });

    static { try { ImageIO.setUseCache(false); } catch (Throwable ignored) {} }

    // ------------------------------------------------------------------ Filter

    public static Img filter(Img s, int f) {
        if (f <= 0) return s;
        int w = s.w(), h = s.h();
        int[] o = new int[s.px().length];
        float cx = w / 2f, cy = h / 2f, maxD = (float) Math.sqrt(cx * cx + cy * cy);
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int c = s.px()[y * w + x];
                int r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
                int nr, ng, nb;
                if (f == 1) { // Schwarzweiss mit etwas mehr Kontrast
                    float l = 0.299f * r + 0.587f * g + 0.114f * b;
                    l = (l - 128f) * 1.12f + 128f;
                    nr = ng = nb = clamp(l);
                } else { // Vintage: Sepia, warm, weicher Kontrast, dunkle Ecken
                    float sr = 0.393f * r + 0.769f * g + 0.189f * b;
                    float sg = 0.349f * r + 0.686f * g + 0.168f * b;
                    float sb = 0.272f * r + 0.534f * g + 0.131f * b;
                    sr = sr * 0.85f + r * 0.15f; sg = sg * 0.85f + g * 0.15f; sb = sb * 0.85f + b * 0.15f;
                    sr = sr * 0.88f + 18f; sg = sg * 0.88f + 12f; sb = sb * 0.88f + 6f;
                    float dx = x - cx, dy = y - cy;
                    float v = 1f - 0.45f * (float) Math.pow(Math.sqrt(dx * dx + dy * dy) / maxD, 2.2);
                    nr = clamp(sr * v); ng = clamp(sg * v); nb = clamp(sb * v);
                }
                o[y * w + x] = 0xFF000000 | (nr << 16) | (ng << 8) | nb;
            }
        }
        return new Img(o, w, h);
    }

    private static int clamp(float v) { return v < 0 ? 0 : v > 255 ? 255 : (int) v; }

    /** Verkleinert mit Mittelwert ueber 2x2 Stichproben (fuer Vorschaubilder). */
    public static Img scale(Img s, int maxW) {
        if (s.w() <= maxW) return s;
        int w = maxW, h = Math.max(1, Math.round(s.h() * (maxW / (float) s.w())));
        int[] o = new int[w * h];
        float sx = s.w() / (float) w, sy = s.h() / (float) h;
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            int r = 0, g = 0, b = 0;
            for (int k = 0; k < 4; k++) {
                int px = Math.min(s.w() - 1, (int) ((x + 0.25f + (k & 1) * 0.5f) * sx));
                int py = Math.min(s.h() - 1, (int) ((y + 0.25f + (k >> 1) * 0.5f) * sy));
                int c = s.px()[py * s.w() + px];
                r += (c >> 16) & 255; g += (c >> 8) & 255; b += c & 255;
            }
            o[y * w + x] = 0xFF000000 | ((r >> 2) << 16) | ((g >> 2) << 8) | (b >> 2);
        }
        return new Img(o, w, h);
    }

    // ------------------------------------------------------------------ JPEG

    public static byte[] jpeg(Img img, float quality) {
        try {
            BufferedImage bi = new BufferedImage(img.w(), img.h(), BufferedImage.TYPE_INT_RGB);
            bi.setRGB(0, 0, img.w(), img.h(), img.px(), 0, img.w());
            ImageWriter w = ImageIO.getImageWritersByFormatName("jpg").next();
            ImageWriteParam p = w.getDefaultWriteParam();
            p.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
            p.setCompressionQuality(quality);
            ByteArrayOutputStream out = new ByteArrayOutputStream(64 * 1024);
            try (MemoryCacheImageOutputStream ios = new MemoryCacheImageOutputStream(out)) {
                w.setOutput(ios);
                w.write(null, new IIOImage(bi, null, null), p);
            } finally { w.dispose(); }
            return out.toByteArray();
        } catch (Exception e) {
            throw new RuntimeException("JPEG fehlgeschlagen", e);
        }
    }

    public static Img decode(byte[] jpg) {
        try {
            BufferedImage bi = ImageIO.read(new ByteArrayInputStream(jpg));
            if (bi == null) return null;
            int w = bi.getWidth(), h = bi.getHeight();
            if (w > 2048 || h > 2048) return null;
            int[] px = bi.getRGB(0, 0, w, h, null, 0, w);
            for (int i = 0; i < px.length; i++) px[i] |= 0xFF000000;
            return new Img(px, w, h);
        } catch (Exception e) {
            return null;
        }
    }

    // ------------------------------------------------------------------ Paket "GRM1"

    public static byte[] pack(List<byte[]> frames, int fps) {
        int size = 8;
        for (byte[] f : frames) size += 4 + f.length;
        ByteBuffer b = ByteBuffer.allocate(size);
        b.put("GRM1".getBytes(StandardCharsets.US_ASCII));
        b.putShort((short) frames.size());
        b.putShort((short) (frames.size() > 1 ? fps : 0));
        for (byte[] f : frames) { b.putInt(f.length); b.put(f); }
        return b.array();
    }

    public static List<byte[]> unpack(byte[] data) {
        ByteBuffer b = ByteBuffer.wrap(data);
        if (data.length < 8 || data[0] != 'G' || data[1] != 'R' || data[2] != 'M' || data[3] != '1') return null;
        b.position(4);
        int n = b.getShort() & 0xFFFF;
        b.getShort();
        if (n < 1 || n > 80) return null;
        List<byte[]> out = new ArrayList<>(n);
        for (int i = 0; i < n; i++) {
            if (b.remaining() < 4) return null;
            int len = b.getInt();
            if (len <= 0 || len > b.remaining()) return null;
            byte[] f = new byte[len];
            b.get(f);
            out.add(f);
        }
        return out;
    }

    // ------------------------------------------------------------------ Anhang (vor dem Senden)

    public static final class Pending {
        private static int seq;
        public final int id = ++seq;
        public final Img photo;          // Original (ungefiltert) – nur bei Fotos
        public final List<byte[]> clip; // fertige JPEG-Bilder – nur bei Clips
        public final int fps;
        public int filter;
        private Img filtered;
        private int filteredFor = -1;

        Pending(Img photo, List<byte[]> clip, int fps) { this.photo = photo; this.clip = clip; this.fps = fps; }

        public boolean isClip() { return clip != null; }
        public int frames() { return clip == null ? 1 : clip.size(); }

        /** Foto mit aktuellem Filter (zwischengespeichert). */
        public Img shown() {
            if (photo == null) return null;
            if (filteredFor != filter) { filtered = filter(photo, filter); filteredFor = filter; }
            return filtered;
        }

        public String key() { return "pending_" + id + "_" + filter; }
    }

    public static volatile Pending pending;
    /** Wird aufgerufen, sobald ein Foto/Clip fertig ist (oeffnet den Chat). */
    public static volatile Runnable onReady;

    public static void setPhoto(Img img) {
        Img s = scale(img, PHOTO_W);
        Platform.runOnMain(() -> {
            pending = new Pending(s, null, 0);
            if (onReady != null) onReady.run();
        });
    }

    public static void discard() { pending = null; }

    /** Foto anfordern: Chat zu, ein paar Ticks warten (HUD aus), dann abgreifen. */
    public static volatile int photoCountdown;
    public static void requestPhoto() { photoCountdown = 3; }
    /** Clip anfordern: Chat zu, dann startet die Aufnahme. */
    public static volatile boolean clipRequested;

    // ------------------------------------------------------------------ Clip-Aufnahme

    private static List<byte[]> rec;
    private static long recStart;
    private static int recTicks;
    private static int queued;

    public static boolean recording() { return rec != null; }
    public static float recSeconds() { return rec == null ? 0 : (System.currentTimeMillis() - recStart) / 1000f; }

    public static void startClip() {
        if (rec != null) return;
        rec = Collections.synchronizedList(new ArrayList<>());
        recStart = System.currentTimeMillis();
        recTicks = 0;
        queued = 0;
    }

    /** Jeden Client-Tick aufrufen; true = jetzt ein Bild abgreifen (10 fps = jeder 2. Tick). */
    public static boolean clipTick() {
        if (rec == null) return false;
        if (queued >= CLIP_SECONDS * CLIP_FPS) { stopClip(); return false; }
        return recTicks++ % (20 / CLIP_FPS) == 0;
    }

    public static void addFrame(Img img) {
        List<byte[]> r = rec;
        if (r == null) return;
        int index = queued++;
        WORK.execute(() -> {
            byte[] j = jpeg(scale(img, CLIP_W), 0.72f);
            synchronized (r) {
                while (r.size() <= index) r.add(null);
                r.set(index, j);
            }
        });
    }

    public static void stopClip() {
        List<byte[]> r = rec;
        rec = null;
        if (r == null) return;
        WORK.execute(() -> { // laeuft nach allen offenen Bildern
            List<byte[]> frames = new ArrayList<>();
            synchronized (r) { for (byte[] f : r) if (f != null) frames.add(f); }
            if (frames.size() < 3) return;
            Platform.runOnMain(() -> {
                pending = new Pending(null, frames, CLIP_FPS);
                if (onReady != null) onReady.run();
            });
        });
    }

    // ------------------------------------------------------------------ Senden

    /** Laedt den Anhang hoch und schickt ihn (mit Text) in die Unterhaltung. */
    public static void send(Pending p, String conv, String text, Consumer<String> result) {
        String t = CosmeticsManager.token();
        if (t == null) { result.accept("Nicht mit Granit verbunden"); return; }
        Img shown = p.isClip() ? null : p.shown();
        WORK.execute(() -> {
            byte[] blob;
            List<byte[]> frames;
            try {
                frames = p.isClip() ? p.clip : List.of(jpeg(shown, 0.86f));
                blob = pack(frames, p.fps);
            } catch (Exception e) {
                Platform.runOnMain(() -> result.accept("Bild konnte nicht gespeichert werden"));
                return;
            }
            BackendClient.postBytes("/api/chat/media", blob, t).thenAccept(res -> {
                String id = res.has("id") ? res.get("id").getAsString() : null;
                if (id == null) { Platform.runOnMain(() -> result.accept("Hochladen fehlgeschlagen")); return; }
                VIEWS.put(id, View.local(frames, p.fps));
                Platform.runOnMain(() -> Chat.send(conv, text, id, result));
            }).exceptionally(e -> {
                Throwable c = e.getCause() != null ? e.getCause() : e;
                String raw = c.getMessage() == null ? "Hochladen fehlgeschlagen" : c.getMessage().replaceAll(" \\(HTTP \\d+\\)$", "");
                Platform.runOnMain(() -> result.accept(raw));
                return null;
            });
        });
    }

    // ------------------------------------------------------------------ Anzeigen

    public static final class View {
        public volatile int state; // 0 laedt, 1 fertig, 2 Fehler
        public volatile List<byte[]> frames = List.of();
        public volatile int fps;

        static View local(List<byte[]> f, int fps) {
            View v = new View();
            v.frames = f; v.fps = fps; v.state = 1;
            return v;
        }

        /** Welches Bild gerade dran ist (Clips laufen in Schleife). */
        public int frameAt(long ms) {
            int n = frames.size();
            if (n <= 1 || fps <= 0) return 0;
            return (int) ((ms * fps / 1000) % n);
        }
    }

    private static final Map<String, View> VIEWS = Collections.synchronizedMap(new LinkedHashMap<>(16, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, View> e) { return size() > 40; }
    });

    public static View view(String mediaId) {
        View v = VIEWS.get(mediaId);
        if (v != null) return v;
        View nv = new View();
        VIEWS.put(mediaId, nv);
        String t = CosmeticsManager.token();
        if (t == null) { nv.state = 2; return nv; }
        BackendClient.getBytes("/api/chat/media/" + mediaId, t).thenAccept(data -> {
            List<byte[]> f = unpack(data);
            if (f == null) { nv.state = 2; return; }
            nv.fps = f.size() > 1 ? (((data[6] & 255) << 8) | (data[7] & 255)) : 0;
            nv.frames = f;
            nv.state = 1;
        }).exceptionally(e -> { nv.state = 2; return null; });
        return nv;
    }

}
