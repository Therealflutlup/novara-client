package de.flutlup.novara.cosmetics;

/**
 * Spieler-Modell als Quader mit Skin-Koordinaten (Minecraft-Pixel, y nach unten, vorne = -z).
 * Unabhaengig von der Minecraft-Version: die Eckpunkte gehen an einen {@link Emit}.
 */
public final class SkinMesh {
    private SkinMesh() {}

    public interface Emit {
        /** Eckpunkt in Bloecken (bereits /16), Textur 0..1, Normale. */
        void vertex(float x, float y, float z, float u, float v, float nx, float ny, float nz);
    }

    /** Teile in der Reihenfolge von StandManager.PARTS. */
    public static final int HEAD = 0, BODY = 1, LEFT_ARM = 2, RIGHT_ARM = 3, LEFT_LEG = 4, RIGHT_LEG = 5;

    /** Zeichnet ein Teil (relativ zu seinem Drehpunkt) samt zweiter Skin-Ebene. */
    public static void part(Emit e, int part, boolean slim) {
        switch (part) {
            case HEAD -> { cube(e, -4, -8, -4, 8, 8, 8, 0, 0, 0f, 64, 64); cube(e, -4, -8, -4, 8, 8, 8, 32, 0, 0.5f, 64, 64); }
            case BODY -> { cube(e, -4, 0, -2, 8, 12, 4, 16, 16, 0f, 64, 64); cube(e, -4, 0, -2, 8, 12, 4, 16, 32, 0.25f, 64, 64); }
            case RIGHT_ARM -> {
                int w = slim ? 3 : 4;
                cube(e, slim ? -2 : -3, -2, -2, w, 12, 4, 40, 16, 0f, 64, 64);
                cube(e, slim ? -2 : -3, -2, -2, w, 12, 4, 40, 32, 0.25f, 64, 64);
            }
            case LEFT_ARM -> {
                int w = slim ? 3 : 4;
                cube(e, -1, -2, -2, w, 12, 4, 32, 48, 0f, 64, 64);
                cube(e, -1, -2, -2, w, 12, 4, 48, 48, 0.25f, 64, 64);
            }
            case RIGHT_LEG -> { cube(e, -2, 0, -2, 4, 12, 4, 0, 16, 0f, 64, 64); cube(e, -2, 0, -2, 4, 12, 4, 0, 32, 0.25f, 64, 64); }
            case LEFT_LEG -> { cube(e, -2, 0, -2, 4, 12, 4, 16, 48, 0f, 64, 64); cube(e, -2, 0, -2, 4, 12, 4, 0, 48, 0.25f, 64, 64); }
            default -> {}
        }
    }

    /** Cape (64x32-Textur), am Koerper-Drehpunkt; vorher nach hinten verschieben und neigen. */
    public static void cape(Emit e) {
        cube(e, -5, 0, -1, 10, 16, 1, 0, 0, 0f, 64, 32);
    }

    /** Quader wie in Minecraft (Box-UV): Groesse w x h x d, Textur-Ursprung (u, v). */
    public static void cube(Emit e, float x, float y, float z, float w, float h, float d, float u, float v, float grow, float tw, float th) {
        float x1 = (x - grow) / 16f, y1 = (y - grow) / 16f, z1 = (z - grow) / 16f;
        float x2 = (x + w + grow) / 16f, y2 = (y + h + grow) / 16f, z2 = (z + d + grow) / 16f;
        // Texturbereiche
        float uA = u / tw, uB = (u + d) / tw, uC = (u + d + w) / tw, uD = (u + d + w + d) / tw, uE = (u + d + w + d + w) / tw;
        float uC2 = (u + d + w + w) / tw;
        float vA = v / th, vB = (v + d) / th, vC = (v + d + h) / th;
        // vorne (-z)
        q(e, 0, 0, -1, x1, y1, z1, uB, vB, x2, y1, z1, uC, vB, x2, y2, z1, uC, vC, x1, y2, z1, uB, vC);
        // hinten (+z)
        q(e, 0, 0, 1, x2, y1, z2, uD, vB, x1, y1, z2, uE, vB, x1, y2, z2, uE, vC, x2, y2, z2, uD, vC);
        // rechts (-x): hinten -> vorne
        q(e, -1, 0, 0, x1, y1, z2, uA, vB, x1, y1, z1, uB, vB, x1, y2, z1, uB, vC, x1, y2, z2, uA, vC);
        // links (+x): vorne -> hinten
        q(e, 1, 0, 0, x2, y1, z1, uC, vB, x2, y1, z2, uD, vB, x2, y2, z2, uD, vC, x2, y2, z1, uC, vC);
        // oben (-y): hinten oben im Bild, vorne unten
        q(e, 0, -1, 0, x1, y1, z2, uB, vA, x2, y1, z2, uC, vA, x2, y1, z1, uC, vB, x1, y1, z1, uB, vB);
        // unten (+y)
        q(e, 0, 1, 0, x1, y2, z1, uC, vA, x2, y2, z1, uC2, vA, x2, y2, z2, uC2, vB, x1, y2, z2, uC, vB);
    }

    private static void q(Emit e, float nx, float ny, float nz,
                          float ax, float ay, float az, float au, float av,
                          float bx, float by, float bz, float bu, float bv,
                          float cx, float cy, float cz, float cu, float cv,
                          float dx, float dy, float dz, float du, float dv) {
        // gleiche Drehrichtung wie die Cosmetic-Quader (sonst schneidet die Rueckseiten-Ausblendung sie weg)
        e.vertex(ax, ay, az, au, av, nx, ny, nz);
        e.vertex(dx, dy, dz, du, dv, nx, ny, nz);
        e.vertex(cx, cy, cz, cu, cv, nx, ny, nz);
        e.vertex(bx, by, bz, bu, bv, nx, ny, nz);
    }
}
