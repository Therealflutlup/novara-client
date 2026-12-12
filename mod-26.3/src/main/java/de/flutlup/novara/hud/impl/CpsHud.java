package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.util.CpsTracker;
import net.minecraft.client.gui.GuiGraphics;

public class CpsHud extends HudElement {
    public CpsHud() { super("CPS", "Klicks pro Sekunde (links | rechts)", 0.005, 0.055, true); }
    @Override protected void draw(GuiGraphics ctx, boolean editor) {
        textBox(ctx, "CPS: " + CpsTracker.left() + " | " + CpsTracker.right());
    }
}
