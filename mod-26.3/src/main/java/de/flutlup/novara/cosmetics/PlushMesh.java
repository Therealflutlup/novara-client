package de.flutlup.novara.cosmetics;

import java.util.ArrayList;
import java.util.List;

/**
 * Plüschi = kleine Chibi-Figur mit beliebigem Spieler-Skin (großer Kopf, kleiner Körper).
 * Koordinaten in Pixeln (y nach unten), Füße bei y = FEET, Kopf-Oberkante bei y = -8.
 */
public final class PlushMesh {
    private PlushMesh() {}

    public static final float FEET = 13.2f;
    /** Beim Sitzen zeigen die Beine nach vorne – Unterkante dann hier. */
    public static final float FEET_SIT = 8.4f;
    private static final float B = 0.6f, LEG_Y = 0.5f;

    /** Groesse je Stil (Mini ist kleiner). */
    public static float size(String style) { return "mini".equals(style) ? 0.72f : 1f; }

    /** Skin-Teile ausgeben (Emit erwartet Bloecke = Pixel/16). */
    public static void body(SkinMesh.Emit out, String style, boolean slim, float time) { body(out, style, slim, time, false); }

    public static void body(SkinMesh.Emit out, String style, boolean slim, float time, boolean sit) {
        float wob = "bobble".equals(style) ? (float) Math.sin(time * 6) : 0f;
        // Kopf (8x8x8, Wackelkopf wackelt)
        SkinMesh.part(at(out, wob * 0.6f, Math.abs(wob) * -0.3f, 0, 1f, 1f), SkinMesh.HEAD, slim);
        // Koerper
        SkinMesh.part(at(out, 0, 0, 0, B, B), SkinMesh.BODY, slim);
        // Arme (leicht schwingend)
        float sw = (float) Math.sin(time * 3) * 0.25f;
        SkinMesh.part(at(out, -3.0f, 1.2f + sw, 0, B, B), SkinMesh.RIGHT_ARM, slim);
        SkinMesh.part(at(out, 3.0f, 1.2f - sw, 0, B, B), SkinMesh.LEFT_ARM, slim);
        // Beine (kurz) – sitzend nach vorne geklappt
        SkinMesh.part(leg(out, -1.2f, sit), SkinMesh.RIGHT_LEG, slim);
        SkinMesh.part(leg(out, 1.2f, sit), SkinMesh.LEFT_LEG, slim);
    }

    /** Bein: am Huft-Drehpunkt; sitzend 90° nach vorne (vorne = -z). */
    private static SkinMesh.Emit leg(SkinMesh.Emit o, float tx, boolean sit) {
        float ty = 12 * B;
        if (!sit) return at(o, tx, ty, 0, B, LEG_Y);
        return (x, y, z, u, v, nx, ny, nz) -> {
            float sx = x * B, sy = y * LEG_Y, sz = z * B;
            o.vertex(sx + tx / 16f, sz + ty / 16f, -sy, u, v, nx, nz, -ny);
        };
    }

    /** Verschieben (Pixel) und skalieren (xz, y) – SkinMesh liefert schon Bloecke. */
    private static SkinMesh.Emit at(SkinMesh.Emit o, float tx, float ty, float tz, float sxz, float sy) {
        return (x, y, z, u, v, nx, ny, nz) -> o.vertex(x * sxz + tx / 16f, y * sy + ty / 16f, z * sxz + tz / 16f, u, v, nx, ny, nz);
    }

    /** Extras je Stil als farbige Quader (Pixel, gleiche Koordinaten wie body). */
    public static List<CosmeticRegistry.Box> extras(String style) {
        List<CosmeticRegistry.Box> l = new ArrayList<>();
        switch (style == null ? "" : style) {
            case "crown" -> {
                int gold = 0xFFFFC93C, ruby = 0xFFE5484D;
                l.add(new CosmeticRegistry.Box(-4.3f, -9.6f, -4.3f, 4.3f, -8f, 4.3f, gold));
                for (float x : new float[]{-3.6f, -0.6f, 2.4f}) l.add(new CosmeticRegistry.Box(x, -11.2f, -4.4f, x + 1.2f, -9.6f, -3.4f, gold));
                l.add(new CosmeticRegistry.Box(-0.5f, -9.3f, -4.5f, 0.5f, -8.3f, -4.3f, ruby, true));
            }
            case "angel" -> {
                int halo = 0xFFFFF3A0, wing = 0xFFF5F7FF;
                l.add(new CosmeticRegistry.Box(-3f, -11.4f, -3f, 3f, -10.8f, -2.4f, halo, true));
                l.add(new CosmeticRegistry.Box(-3f, -11.4f, 2.4f, 3f, -10.8f, 3f, halo, true));
                l.add(new CosmeticRegistry.Box(-3f, -11.4f, -2.4f, -2.4f, -10.8f, 2.4f, halo, true));
                l.add(new CosmeticRegistry.Box(2.4f, -11.4f, -2.4f, 3f, -10.8f, 2.4f, halo, true));
                l.add(new CosmeticRegistry.Box(-6.5f, -0.5f, 1.3f, -1f, 4.5f, 1.9f, wing));
                l.add(new CosmeticRegistry.Box(1f, -0.5f, 1.3f, 6.5f, 4.5f, 1.9f, wing));
            }
            case "heart" -> {
                int red = 0xFFFF4D6D;
                l.add(new CosmeticRegistry.Box(-2.2f, 1.2f, -2.6f, -0.2f, 2.6f, -1.6f, red));
                l.add(new CosmeticRegistry.Box(0.2f, 1.2f, -2.6f, 2.2f, 2.6f, -1.6f, red));
                l.add(new CosmeticRegistry.Box(-1.8f, 2.6f, -2.6f, 1.8f, 3.8f, -1.6f, red));
                l.add(new CosmeticRegistry.Box(-0.8f, 3.8f, -2.6f, 0.8f, 4.8f, -1.6f, red));
            }
            case "party" -> {
                int a = 0xFF8B5CF6, b = 0xFFFFC93C;
                l.add(new CosmeticRegistry.Box(-2.5f, -10f, -2.5f, 2.5f, -8f, 2.5f, a));
                l.add(new CosmeticRegistry.Box(-1.5f, -12f, -1.5f, 1.5f, -10f, 1.5f, b));
                l.add(new CosmeticRegistry.Box(-0.6f, -13.4f, -0.6f, 0.6f, -12f, 0.6f, a));
            }
            default -> {}
        }
        return l;
    }

    /**
     * Wo und wie gross das Plüschi sitzt: {x, y, z, scale, drehenUm180(0/1), teil(0=Wurzel,1=Kopf,2=Koerper)} in Pixeln.
     * hop = 0..1 (Huepfen beim Haustier).
     */
    public static float[] anchor(String pos, String style, float time) { return anchor(pos, style, time, false); }

    public static float[] anchor(String pos, String style, float time, boolean sit) {
        float s = size(style);
        float FEET = sit ? FEET_SIT : PlushMesh.FEET;
        switch (pos == null ? "" : pos) {
            case "head": { float k = 0.34f * s; return new float[]{0, -8f - FEET * k, 0, k, 0, 1}; }
            case "back": { float k = 0.36f * s; return new float[]{0, 1f + 8f * k, 2f + 4f * k, k, 1, 2}; }
            case "belt": { float k = 0.3f * s; return new float[]{-5.2f, 9f + 8f * k, -0.5f, k, 0, 2}; }
            case "pet": {
                float k = 0.62f * s;
                float hop = (float) Math.abs(Math.sin(time * 4)) * 2.2f;
                return new float[]{15f, 24f - FEET * k - hop, 3f, k, 0, 0};
            }
            default: { float k = 0.32f * s; return new float[]{-5.6f, -FEET * k, 0.3f, k, 0, 2}; } // Schulter
        }
    }
}
