package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.DrawContext;

import java.util.Locale;

public class SaturationHud extends HudElement {
    public SaturationHud() { super("Sättigung", "Versteckter Sättigungswert deines Hungers", 0.005, 0.60, false); }
    @Override protected void draw(DrawContext ctx, boolean editor) {
        float s = mc.player != null ? mc.player.getHungerManager().getSaturationLevel() : 5.2f;
        textBox(ctx, String.format(Locale.ROOT, "Sättigung: %.1f", s));
    }
}
