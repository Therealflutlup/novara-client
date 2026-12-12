package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.util.TpsTracker;
import net.minecraft.client.gui.DrawContext;

import java.util.Locale;

public class TpsHud extends HudElement {
    public TpsHud() { super("TPS", "Geschätzte Server-Ticks pro Sekunde", 0.005, 0.28, false); }
    @Override protected void draw(DrawContext ctx, boolean editor) {
        textBox(ctx, "TPS: " + String.format(Locale.ROOT, "%.1f", TpsTracker.getTps()));
    }
}
