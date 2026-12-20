package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.util.Mth;

/** Blickwinkel (Yaw/Pitch) – praktisch zum genauen Bauen und für Farmen. */
public class RotationHud extends HudElement {
    public RotationHud() { super("Blickwinkel", "Zeigt Yaw und Pitch deiner Blickrichtung", 0.005, 0.30, false); }

    @Override
    protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        if (mc.player == null) { textBox(ctx, "Yaw: 90.0  Pitch: 12.5"); return; }
        float yaw = Mth.wrapDegrees(mc.player.getYRot()), pitch = mc.player.getXRot();
        textBox(ctx, String.format("Yaw: %.1f  Pitch: %.1f", yaw, pitch));
    }
}
