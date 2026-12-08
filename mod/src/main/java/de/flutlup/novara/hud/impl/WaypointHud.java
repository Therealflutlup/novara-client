package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import de.flutlup.novara.waypoint.Waypoint;
import de.flutlup.novara.waypoint.WaypointManager;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.util.math.MathHelper;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public class WaypointHud extends HudElement {
    public final SliderSetting max = add(new SliderSetting("Max. Anzahl", 1, 10, 5, 1));
    public final BoolSetting deathPoint = add(new BoolSetting("Todespunkt speichern", true));
    private static final String[] ARROWS = {"↑", "↗", "→", "↘", "↓", "↙", "←", "↖"};

    public WaypointHud() { super("Wegpunkte", "Nächste Wegpunkte mit Richtung (/wp add <Name>)", 0.40, 0.01, true); }

    @Override protected void draw(DrawContext ctx, boolean editor) {
        List<String> l = new ArrayList<>();
        if (mc.player != null) {
            List<Waypoint> list = new ArrayList<>(WaypointManager.forCurrentWorld());
            double px = mc.player.getX(), pz = mc.player.getZ();
            list.sort(Comparator.comparingDouble(w -> w.distanceSq(px, pz)));
            int shown = 0;
            for (Waypoint w : list) {
                if (shown++ >= max.getInt()) break;
                double dx = w.x + 0.5 - px, dz = w.z + 0.5 - pz;
                double target = Math.toDegrees(Math.atan2(-dx, dz));
                double rel = MathHelper.wrapDegrees(target - mc.player.getYaw());
                int idx = Math.floorMod((int) Math.round(rel / 45.0), 8);
                int dist = (int) Math.sqrt(dx * dx + dz * dz);
                l.add(ARROWS[idx] + " " + w.name + " §7" + dist + "m");
            }
        }
        if (l.isEmpty()) {
            if (!editor) { width = 0; height = 0; return; }
            l.add("↗ Basis §7120m");
        }
        lines(ctx, l);
    }
}
