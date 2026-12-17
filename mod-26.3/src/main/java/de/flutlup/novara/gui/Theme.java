package de.flutlup.novara.gui;

import net.minecraft.client.gui.GuiGraphicsExtractor;

public final class Theme {
    public static final int BG = 0xF0111214;
    public static final int SIDEBAR = 0xF00B0C0D;
    public static final int CARD = 0xFF1C1D21;
    public static final int CARD_HOVER = 0xFF26282D;
    public static final int ACCENT = 0xFFE8833A;
    public static final int ACCENT_2 = 0xFFF5B041;
    public static final int TEXT = 0xFFFFFFFF;
    public static final int MUTED = 0xFF8F9098;
    public static final int OFF = 0xFF3A3C42;

    private Theme() {}

    public static void roundRect(GuiGraphicsExtractor ctx, int x, int y, int w, int h, int color) {
        ctx.fill(x + 1, y, x + w - 1, y + h, color);
        ctx.fill(x, y + 1, x + 1, y + h - 1, color);
        ctx.fill(x + w - 1, y + 1, x + w, y + h - 1, color);
    }

    public static void gradientH(GuiGraphicsExtractor ctx, int x, int y, int w, int h, int left, int right) {
        int steps = Math.max(1, w / 4);
        for (int i = 0; i < steps; i++) {
            float t = i / (float) Math.max(1, steps - 1);
            int x1 = x + i * w / steps, x2 = x + (i + 1) * w / steps;
            ctx.fill(x1, y, x2, y + h, lerp(left, right, t));
        }
    }

    public static int lerp(int a, int b, float t) {
        int aa = (a >>> 24), ar = (a >> 16) & 0xFF, ag = (a >> 8) & 0xFF, ab = a & 0xFF;
        int ba = (b >>> 24), br = (b >> 16) & 0xFF, bg = (b >> 8) & 0xFF, bb = b & 0xFF;
        return ((int) (aa + (ba - aa) * t) << 24) | ((int) (ar + (br - ar) * t) << 16)
                | ((int) (ag + (bg - ag) * t) << 8) | (int) (ab + (bb - ab) * t);
    }

    public static void toggle(GuiGraphicsExtractor ctx, int x, int y, boolean on) {
        roundRect(ctx, x, y, 22, 11, on ? ACCENT : OFF);
        int knob = on ? x + 12 : x + 2;
        ctx.fill(knob, y + 2, knob + 8, y + 9, 0xFFFFFFFF);
    }

    /** Schalter mit gleitendem Knopf (p = 0..1). */
    public static void toggle(GuiGraphicsExtractor ctx, int x, int y, float p) {
        roundRect(ctx, x, y, 20, 10, lerp(OFF, ACCENT, p));
        int knob = x + 2 + Math.round(9 * p);
        ctx.fill(knob, y + 2, knob + 7, y + 8, 0xFFFFFFFF);
    }

    /** Farbe mit Deckkraft multiplizieren. */
    public static int alpha(int color, float a) {
        int al = Math.round(((color >>> 24) & 0xFF) * Math.max(0, Math.min(1, a)));
        return (al << 24) | (color & 0xFFFFFF);
    }

    public static boolean inside(double mx, double my, int x, int y, int w, int h) {
        return mx >= x && my >= y && mx < x + w && my < y + h;
    }

    /** Weiche Einblend-Kurve (0..1) fuer Menues, ca. 200 ms. */
    public static float openEase(long openedAt) {
        float p = Math.min(1f, (System.currentTimeMillis() - openedAt) / 200f);
        float q = 1f - p;
        return 1f - q * q * q;
    }

    /** Pulsierender Wert 0..1 fuer leuchtende Akzente. */
    public static float pulse(float speed) {
        return (float) (Math.sin(System.currentTimeMillis() / 1000.0 * speed * Math.PI * 2) * 0.5 + 0.5);
    }
}
