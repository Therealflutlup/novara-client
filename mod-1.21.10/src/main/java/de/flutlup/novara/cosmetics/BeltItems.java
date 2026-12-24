package de.flutlup.novara.cosmetics;

import java.util.ArrayList;
import java.util.List;

/** Gürtel-Items: Gürtel um die Hüfte + Gegenstand an der linken Hüfte (Pixel im Körper-Raum, y nach unten). */
public final class BeltItems {
    private BeltItems() {}

    private static CosmeticRegistry.Box b(float x1, float y1, float z1, float x2, float y2, float z2, int c) { return new CosmeticRegistry.Box(x1, y1, z1, x2, y2, z2, c); }
    private static CosmeticRegistry.Box g(float x1, float y1, float z1, float x2, float y2, float z2, int c) { return new CosmeticRegistry.Box(x1, y1, z1, x2, y2, z2, c, true); }

    /** Mit Farbe (faerbt Klinge/Kopf/Leuchtteile) und Platz: left, right (gespiegelt), back (senkrecht auf dem Ruecken). */
    public static List<CosmeticRegistry.Box> get(PlushManager.Belt belt) {
        if (belt == null) return new ArrayList<>();
        int tint = de.flutlup.novara.social.Tint.parse(belt.color());
        List<CosmeticRegistry.Box> raw = get(belt.id());
        List<CosmeticRegistry.Box> out = new ArrayList<>();
        boolean neon = "neon_sword".equals(belt.id());
        for (int i = 0; i < raw.size(); i++) {
            CosmeticRegistry.Box b = raw.get(i);
            boolean strap = i < (neon ? 3 : 2); // Guertel + Schnalle nicht einfaerben
            int c = strap || tint < 0 ? b.color() : de.flutlup.novara.social.Tint.apply(b.color(), tint);
            if (strap && "back".equals(belt.pos())) { out.add(new CosmeticRegistry.Box(b.x1(), b.y1(), b.z1(), b.x2(), b.y2(), b.z2(), c, b.glow())); continue; }
            float x1 = b.x1(), x2 = b.x2(), y1 = b.y1(), y2 = b.y2(), z1 = b.z1(), z2 = b.z2();
            if (!strap) switch (belt.pos() == null ? "left" : belt.pos()) {
                case "right" -> { float t = -x2; x2 = -x1; x1 = t; }
                case "back" -> { // Huefte (x 4..6) -> hinter dem Ruecken, Griff oben an der Schulter
                    float nx1 = z1, nx2 = z2, nz1 = 2.3f + (x1 - 4f), nz2 = 2.3f + (x2 - 4f);
                    x1 = nx1; x2 = nx2; z1 = nz1; z2 = nz2; y1 -= 8.5f; y2 -= 8.5f;
                }
                default -> {}
            }
            out.add(new CosmeticRegistry.Box(x1, y1, z1, x2, y2, z2, c, b.glow()));
        }
        return out;
    }

    public static List<CosmeticRegistry.Box> get(String id) {
        List<CosmeticRegistry.Box> l = new ArrayList<>();
        if (id == null) return l;
        boolean neon = "neon_sword".equals(id);
        // Guertel
        l.add(b(-4.25f, 10.6f, -2.25f, 4.25f, 11.8f, 2.25f, neon ? 0xFF15101F : 0xFF3B2A1A));
        if (neon) {
            l.add(g(-4.3f, 10.6f, -2.3f, 4.3f, 10.85f, 2.3f, 0xFF00E5FF));
            l.add(g(-1.0f, 10.5f, -2.45f, 1.0f, 11.9f, -2.25f, 0xFFB14CFF));
        } else l.add(b(-1.0f, 10.5f, -2.45f, 1.0f, 11.9f, -2.25f, 0xFFD4A63A));
        switch (id) {
            case "wood_sword" -> sword(l, 0xFF5A3A1E, 0xFF6B4423, 0xFFB08850, 0xFF8A6A3A);
            case "diamond_sword" -> sword(l, 0xFF3B2A1A, 0xFF1F5F5B, 0xFF4EE2D8, 0xFF2FB8AE);
            case "neon_sword" -> {
                l.add(b(4.15f, 9.4f, -0.45f, 4.95f, 13.0f, 0.45f, 0xFF1A1424));      // Griff
                l.add(g(4.05f, 8.8f, -0.6f, 5.05f, 9.4f, 0.6f, 0xFFB14CFF));          // Knauf
                l.add(g(4.0f, 13.0f, -1.9f, 5.1f, 13.8f, 1.9f, 0xFFB14CFF));          // Parierstange
                l.add(b(4.2f, 13.8f, -0.55f, 4.9f, 21.2f, 0.55f, 0xFF120B1F));        // Klinge (dunkel)
                l.add(g(4.18f, 13.8f, -0.8f, 4.92f, 21.2f, -0.55f, 0xFF00E5FF));      // Neon-Kante vorne
                l.add(g(4.18f, 13.8f, 0.55f, 4.92f, 21.2f, 0.8f, 0xFF00E5FF));        // Neon-Kante hinten
                l.add(g(4.3f, 21.2f, -0.4f, 4.8f, 22.4f, 0.4f, 0xFFB14CFF));          // Spitze
            }
            case "pickaxe" -> {
                l.add(b(4.2f, 9.2f, -0.3f, 4.8f, 19.5f, 0.3f, 0xFF6B4423));
                l.add(b(4.05f, 8.6f, -3.2f, 4.95f, 9.8f, 3.2f, 0xFF9AA0A6));
                l.add(b(4.05f, 9.8f, -3.2f, 4.95f, 10.6f, -2.2f, 0xFF7C8288));
                l.add(b(4.05f, 9.8f, 2.2f, 4.95f, 10.6f, 3.2f, 0xFF7C8288));
            }
            case "axe" -> {
                l.add(b(4.2f, 9.2f, -0.3f, 4.8f, 19.0f, 0.3f, 0xFF6B4423));
                l.add(b(4.05f, 9.0f, 0.3f, 4.95f, 12.6f, 2.4f, 0xFF9AA0A6));
                l.add(b(4.05f, 9.4f, 2.4f, 4.95f, 12.2f, 3.0f, 0xFFC9CED3));
            }
            case "pouch" -> {
                l.add(b(4.0f, 11.0f, -1.5f, 5.7f, 14.6f, 1.5f, 0xFF8B5A2B));
                l.add(b(3.95f, 10.8f, -1.6f, 5.8f, 12.0f, 1.6f, 0xFF6E4520));
                l.add(g(5.75f, 11.6f, -0.3f, 5.95f, 12.2f, 0.3f, 0xFFFFC93C));
            }
            case "lantern" -> {
                l.add(b(4.4f, 10.6f, -0.15f, 4.7f, 11.6f, 0.15f, 0xFF3A3F45));
                l.add(b(3.9f, 11.6f, -1.0f, 5.9f, 12.2f, 1.0f, 0xFF3A3F45));
                l.add(g(4.05f, 12.2f, -0.85f, 5.75f, 14.2f, 0.85f, 0xFFFFB347));
                l.add(b(3.9f, 14.2f, -1.0f, 5.9f, 14.8f, 1.0f, 0xFF3A3F45));
            }
            default -> {}
        }
        return l;
    }

    private static void sword(List<CosmeticRegistry.Box> l, int pommel, int grip, int blade, int edge) {
        l.add(b(4.15f, 9.4f, -0.4f, 4.95f, 13.0f, 0.4f, grip));
        l.add(b(4.1f, 8.9f, -0.5f, 5.0f, 9.4f, 0.5f, pommel));
        l.add(b(4.0f, 13.0f, -1.7f, 5.1f, 13.8f, 1.7f, pommel));
        l.add(b(4.2f, 13.8f, -0.6f, 4.9f, 21.0f, 0.6f, blade));
        l.add(b(4.25f, 21.0f, -0.35f, 4.85f, 22.0f, 0.35f, edge));
    }
}
