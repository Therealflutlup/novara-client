package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.world.level.LightLayer;

public class LightHud extends HudElement {
    public LightHud() { super("Licht", "Blocklicht an deiner Position (unter 1 spawnen Monster)", 0.005, 0.56, false); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        int l = (mc.level != null && mc.player != null) ? mc.level.getBrightness(LightLayer.BLOCK, mc.player.blockPosition()) : 7;
        String t = "Licht: " + l;
        textBox(ctx, t);
        if (l == 0) ctx.fill(width - 3, 2, width - 1, height - 2, 0xFFFF5555);
    }
}
