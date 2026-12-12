package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import java.util.Locale;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class SaturationHud extends HudElement {
    public SaturationHud() { super("Sättigung", "Versteckter Sättigungswert deines Hungers", 0.005, 0.60, false); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        float s = mc.player != null ? mc.player.getFoodData().getSaturationLevel() : 5.2f;
        textBox(ctx, String.format(Locale.ROOT, "Sättigung: %.1f", s));
    }
}
