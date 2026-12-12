package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.DrawContext;

public class FpsHud extends HudElement {
    public FpsHud() { super("FPS", "Bilder pro Sekunde", 0.005, 0.01, true); }
    @Override protected void draw(DrawContext ctx, boolean editor) { textBox(ctx, "FPS: " + mc.getCurrentFps()); }
}
