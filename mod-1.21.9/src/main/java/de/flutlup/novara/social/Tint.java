package de.flutlup.novara.social;

/** Faerbt Cosmetics nach Wunsch ein (Helligkeit des Originals bleibt erhalten). */
public final class Tint {
    private Tint() {}

    /** "#RRGGBB" -> 0xRRGGBB, leer/ungueltig -> -1 (keine Faerbung). */
    public static int parse(String hex) {
        if (hex == null || !hex.matches("#[0-9A-Fa-f]{6}")) return -1;
        return Integer.parseInt(hex.substring(1), 16);
    }

    public static int apply(int argb, int tint) {
        if (tint < 0) return argb;
        int a = argb >>> 24;
        int r = (argb >> 16) & 0xFF, g = (argb >> 8) & 0xFF, b = argb & 0xFF;
        float lum = (0.3f * r + 0.59f * g + 0.11f * b) / 255f;
        float k = 0.35f + 0.9f * lum; // dunkle Stellen bleiben dunkler, helle leuchten
        int tr = Math.min(255, (int) (((tint >> 16) & 0xFF) * k));
        int tg = Math.min(255, (int) (((tint >> 8) & 0xFF) * k));
        int tb = Math.min(255, (int) ((tint & 0xFF) * k));
        return (a << 24) | (tr << 16) | (tg << 8) | tb;
    }

    public static int argb(String hex, int fallback) {
        int c = parse(hex);
        return c < 0 ? fallback : 0xFF000000 | c;
    }
}
