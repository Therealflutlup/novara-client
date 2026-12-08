package de.flutlup.novara.util;

/** Der Server schickt alle 20 Ticks ein Zeit-Paket – daraus schaetzen wir die TPS. */
public final class TpsTracker {
    private static long last = -1;
    private static double tps = 20.0;

    private TpsTracker() {}

    public static void onTimeUpdate() {
        long now = System.currentTimeMillis();
        if (last > 0) {
            double seconds = (now - last) / 1000.0;
            if (seconds > 0.2) {
                double sample = Math.min(20.0, 20.0 / seconds);
                tps = tps * 0.7 + sample * 0.3;
            }
        }
        last = now;
    }

    public static void reset() { last = -1; tps = 20.0; }
    public static double getTps() { return tps; }
}
