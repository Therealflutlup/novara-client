package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import java.util.Locale;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class SpeedHud extends HudElement {
    private double lastX, lastZ, speed;
    private long lastTime;

    public SpeedHud() { super("Tempo", "Deine Geschwindigkeit in Blöcken pro Sekunde", 0.005, 0.325, false); }

    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        if (mc.player != null) {
            long now = System.currentTimeMillis();
            if (now - lastTime >= 250) {
                double dx = mc.player.getX() - lastX, dz = mc.player.getZ() - lastZ;
                double dt = (now - lastTime) / 1000.0;
                if (lastTime != 0 && dt < 2) speed = Math.sqrt(dx * dx + dz * dz) / dt;
                lastX = mc.player.getX(); lastZ = mc.player.getZ(); lastTime = now;
            }
        }
        textBox(ctx, String.format(Locale.ROOT, "Tempo: %.1f m/s", speed));
    }
}
