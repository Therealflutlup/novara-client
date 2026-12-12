package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.util.TpsTracker;
import java.util.Locale;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class TpsHud extends HudElement {
    public TpsHud() { super("TPS", "Geschätzte Server-Ticks pro Sekunde", 0.005, 0.28, false); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        textBox(ctx, "TPS: " + String.format(Locale.ROOT, "%.1f", TpsTracker.getTps()));
    }
}
