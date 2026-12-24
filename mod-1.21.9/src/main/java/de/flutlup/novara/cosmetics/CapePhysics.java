package de.flutlup.novara.cosmetics;

import java.util.HashMap;
import java.util.Iterator;
import java.util.Map;

/**
 * Weichere, lebendigere Cape-Bewegung: Feder-Daempfer statt starrer Winkel,
 * leichtes Wehen im Stand und Flattern beim Laufen. Arbeitet auf den drei Cape-Werten,
 * die Minecraft fuer jeden Spieler berechnet (Flattern, Neigung nach hinten, Neigung zur Seite).
 */
public final class CapePhysics {
    private CapePhysics() {}

    private static final class S { float lean, leanV, side, sideV; long t; }
    private static final Map<Integer, S> STATE = new HashMap<>();
    private static long lastCleanup;

    public static volatile boolean enabled = true;

    /** Liefert {flap, lean, lean2}. */
    public static float[] apply(int id, float flap, float lean, float lean2) {
        if (!enabled) return new float[]{flap, lean, lean2};
        long now = System.nanoTime();
        S s = STATE.get(id);
        float time = (now / 1_000_000L % 1_000_000L) / 1000f;
        float seed = (id * 0.618f) % 6.283f;
        // Ziel: Minecraft-Wert + leichtes Wehen
        float targetLean = lean + 2.0f + (float) Math.sin(time * 1.4f + seed) * 1.6f + (float) Math.sin(time * 0.53f + seed * 2) * 0.8f;
        float targetSide = lean2 + (float) Math.sin(time * 0.9f + seed) * 3.0f;
        if (s == null) {
            s = new S();
            s.lean = targetLean; s.side = targetSide; s.t = now;
            STATE.put(id, s);
        }
        float dt = Math.min(0.05f, Math.max(0f, (now - s.t) / 1e9f));
        s.t = now;
        if (dt > 0) {
            // Feder mit etwas Nachschwingen (Daempfung unter kritisch)
            final float k = 70f, c = 10f;
            int steps = dt > 0.017f ? 2 : 1;
            float h = dt / steps;
            for (int i = 0; i < steps; i++) {
                s.leanV += (k * (targetLean - s.lean) - c * s.leanV) * h;
                s.lean += s.leanV * h;
                s.sideV += (k * (targetSide - s.side) - c * s.sideV) * h;
                s.side += s.sideV * h;
            }
        }
        // Flattern: je schneller (= je weiter nach hinten), desto staerker
        float speed = Math.max(0f, Math.min(1f, lean / 40f));
        float flutter = (float) Math.sin(time * (8f + 7f * speed) + seed) * speed * 3.5f
                + (float) Math.sin(time * 17f + seed * 3) * speed * 1.2f;
        float outLean = Math.max(-8f, Math.min(110f, s.lean));
        float outSide = Math.max(-40f, Math.min(40f, s.side));
        if (now - lastCleanup > 10_000_000_000L) {
            lastCleanup = now;
            for (Iterator<S> it = STATE.values().iterator(); it.hasNext(); ) if (now - it.next().t > 5_000_000_000L) it.remove();
        }
        return new float[]{flap + flutter, outLean, outSide};
    }
}
