package de.flutlup.novara.gui;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.social.Media;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.texture.NativeImage;
import net.minecraft.client.util.ScreenshotRecorder;
import net.minecraft.util.Identifier;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Consumer;
import java.util.function.Supplier;

/** Fotos/Clips: Bild vom Bildschirm abgreifen und als Textur anzeigen (je Minecraft-Version). */
public final class MediaTex {
    private MediaTex() {}

    public record Tex(Identifier id, int w, int h) {}

    private static final int MAX = 48;
    private static final Map<String, Tex> TEX = new LinkedHashMap<>(16, 0.75f, true);
    private static int counter;

    /** Textur zu einem Schluessel; das Bild wird nur beim ersten Mal erzeugt. null = (noch) kein Bild. */
    public static Tex get(String key, Supplier<Media.Img> img) {
        Tex t = TEX.get(key);
        if (t != null) return t;
        Media.Img m = img.get();
        if (m == null) return null;
        NativeImage ni = new NativeImage(m.w(), m.h(), false);
        int[] px = m.px();
        for (int y = 0; y < m.h(); y++) for (int x = 0; x < m.w(); x++) ni.setColorArgb(x, y, px[y * m.w() + x] | 0xFF000000);
        Identifier id = CosmeticsManager.registerImage("media/m" + (++counter), ni);
        t = new Tex(id, m.w(), m.h());
        TEX.put(key, t);
        while (TEX.size() > MAX) {
            var it = TEX.entrySet().iterator();
            Tex old = it.next().getValue();
            it.remove();
            MinecraftClient.getInstance().getTextureManager().destroyTexture(old.id());
        }
        return t;
    }

    /** Alle Medien-Texturen freigeben (z. B. wenn der Chat zugeht). */
    public static void clear() {
        for (Tex t : TEX.values()) MinecraftClient.getInstance().getTextureManager().destroyTexture(t.id());
        TEX.clear();
    }

    /** Aktuelles Spielbild abgreifen, auf maxW verkleinert. Callback kommt im Render-Thread. */
    public static void grab(int maxW, Consumer<Media.Img> done) {
        MinecraftClient mc = MinecraftClient.getInstance();
        ScreenshotRecorder.takeScreenshot(mc.getFramebuffer(), ni -> {
            try { done.accept(sample(ni, maxW)); } finally { ni.close(); }
        });
    }

    private static Media.Img sample(NativeImage ni, int maxW) {
        int sw = ni.getWidth(), sh = ni.getHeight();
        int w = Math.min(maxW, sw), h = Math.max(1, Math.round(sh * (w / (float) sw)));
        int[] o = new int[w * h];
        float sx = sw / (float) w, sy = sh / (float) h;
        boolean avg = sx > 1.4f;
        for (int y = 0; y < h; y++) for (int x = 0; x < w; x++) {
            if (!avg) { o[y * w + x] = ni.getColorArgb(Math.min(sw - 1, (int) (x * sx)), Math.min(sh - 1, (int) (y * sy))) | 0xFF000000; continue; }
            int r = 0, g = 0, b = 0;
            for (int k = 0; k < 4; k++) {
                int c = ni.getColorArgb(Math.min(sw - 1, (int) ((x + 0.25f + (k & 1) * 0.5f) * sx)), Math.min(sh - 1, (int) ((y + 0.25f + (k >> 1) * 0.5f) * sy)));
                r += (c >> 16) & 255; g += (c >> 8) & 255; b += c & 255;
            }
            o[y * w + x] = 0xFF000000 | ((r >> 2) << 16) | ((g >> 2) << 8) | (b >> 2);
        }
        return new Media.Img(o, w, h);
    }
}
