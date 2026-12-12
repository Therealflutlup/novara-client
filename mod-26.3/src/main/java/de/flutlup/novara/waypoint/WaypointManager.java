package de.flutlup.novara.waypoint;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import net.minecraft.client.Minecraft;

public final class WaypointManager {
    public static final List<Waypoint> ALL = new CopyOnWriteArrayList<>();
    private static final int[] COLORS = {0xFF55FFFF, 0xFFFF55FF, 0xFFFFFF55, 0xFF55FF55, 0xFFFF5555, 0xFF5555FF, 0xFFFFAA00};

    private WaypointManager() {}

    public static String worldKey() {
        Minecraft mc = Minecraft.getInstance();
        if (mc.getCurrentServer() != null) return "server:" + mc.getCurrentServer().ip.toLowerCase();
        if (mc.getSingleplayerServer() != null) return "local:" + mc.getSingleplayerServer().getWorldData().getLevelName();
        return "unbekannt";
    }

    public static String dimensionKey() {
        Minecraft mc = Minecraft.getInstance();
        return mc.level == null ? "?" : mc.level.dimension().identifier().toString();
    }

    public static List<Waypoint> forCurrentWorld() {
        String w = worldKey(), d = dimensionKey();
        List<Waypoint> out = new ArrayList<>();
        for (Waypoint wp : ALL) if (wp.world.equals(w) && wp.dimension.equals(d)) out.add(wp);
        return out;
    }

    public static Waypoint add(String name, int x, int y, int z) {
        remove(name);
        Waypoint wp = new Waypoint(name, x, y, z, dimensionKey(), worldKey(), COLORS[Math.floorMod(name.hashCode(), COLORS.length)]);
        ALL.add(wp);
        return wp;
    }

    public static boolean remove(String name) {
        String w = worldKey();
        return ALL.removeIf(wp -> wp.world.equals(w) && wp.name.equalsIgnoreCase(name));
    }

    public static int clear() {
        String w = worldKey();
        int before = ALL.size();
        ALL.removeIf(wp -> wp.world.equals(w));
        return before - ALL.size();
    }
}
