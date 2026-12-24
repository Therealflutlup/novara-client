package de.flutlup.novara.gui;

import java.util.HashMap;
import java.util.Map;

/** Kleine Animations-Hilfe: Werte gleiten pro Bild weich zum Ziel (unabhaengig von der Bildrate). */
public final class Anim {
    private static final Map<Object, float[]> VALUES = new HashMap<>();
    private static long lastFrame = System.nanoTime();
    private static float dt = 0.016f;

    private Anim() {}

    /** Einmal pro Bild aufrufen (vor dem Zeichnen). */
    public static void frame() {
        long now = System.nanoTime();
        dt = Math.min(0.1f, Math.max(0.001f, (now - lastFrame) / 1_000_000_000f));
        lastFrame = now;
    }

    /** Wert fuer "key" gleitet zu "target"; speed = wie schnell (ca. 10 = 100 ms). */
    public static float to(Object key, float target, float speed) {
        float[] v = VALUES.computeIfAbsent(key, k -> new float[]{target});
        v[0] += (target - v[0]) * (1f - (float) Math.exp(-speed * dt));
        if (Math.abs(target - v[0]) < 0.001f) v[0] = target;
        return v[0];
    }

    public static float to(Object key, boolean on, float speed) { return to(key, on ? 1f : 0f, speed); }

    /** Startwert setzen (z. B. damit etwas von 0 einblendet). */
    public static void set(Object key, float value) { VALUES.put(key, new float[]{value}); }

    public static void forget(Object key) { VALUES.remove(key); }

    public static float smooth(float t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
}
