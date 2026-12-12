package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import java.util.Locale;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class MemoryHud extends HudElement {
    public MemoryHud() { super("RAM", "Arbeitsspeicher von Minecraft", 0.005, 0.37, false); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        Runtime r = Runtime.getRuntime();
        double used = (r.totalMemory() - r.freeMemory()) / 1073741824.0;
        double max = r.maxMemory() / 1073741824.0;
        textBox(ctx, String.format(Locale.ROOT, "RAM: %.1f / %.1f GB", used, max));
    }
}
