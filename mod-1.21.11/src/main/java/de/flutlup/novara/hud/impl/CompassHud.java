package de.flutlup.novara.hud.impl;

import de.flutlup.novara.gui.Theme;
import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.util.math.MathHelper;

public class CompassHud extends HudElement {
    private static final String[] DIRS = {"S", "SW", "W", "NW", "N", "NO", "O", "SO"};

    public CompassHud() { super("Kompass", "Kompass-Leiste oben am Bildschirm", 0.40, 0.005, false); }

    @Override protected void draw(DrawContext ctx, boolean editor) {
        width = 140; height = 16;
        if (background.isOn()) ctx.fill(0, 0, width, height, 0x90000000);
        float yaw = mc.player != null ? MathHelper.wrapDegrees(mc.player.getYaw()) : 0f;
        ctx.enableScissor(0, 0, width, height);
        for (int i = -16; i <= 16; i++) {
            float deg = (float) (Math.floor(yaw / 15f) * 15f + i * 15f);
            float off = (deg - yaw) * 1.4f;
            int x = (int) (width / 2f + off);
            int idx = Math.floorMod(Math.round(deg / 45f), 8);
            if (Math.floorMod((int) deg, 45) == 0) {
                String d = DIRS[idx];
                int col = d.equals("N") ? 0xFFFF5555 : textColor.color();
                ctx.drawText(mc.textRenderer, d, x - mc.textRenderer.getWidth(d) / 2, 4, col, true);
            } else {
                ctx.fill(x, 6, x + 1, 10, 0x80FFFFFF);
            }
        }
        ctx.disableScissor();
        ctx.fill(width / 2, 0, width / 2 + 1, 3, Theme.ACCENT);
        ctx.fill(width / 2, height - 3, width / 2 + 1, height, Theme.ACCENT);
    }
}
