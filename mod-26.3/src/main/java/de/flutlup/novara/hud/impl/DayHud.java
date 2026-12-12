package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class DayHud extends HudElement {
    public DayHud() { super("Tag", "Welttag und Uhrzeit im Spiel", 0.005, 0.52, false); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        long t = mc.level != null ? mc.level.getOverworldClockTime() : 30000;
        long day = t / 24000 + 1;
        long tod = (t + 6000) % 24000;
        textBox(ctx, String.format("Tag %d • %02d:%02d", day, tod / 1000, (tod % 1000) * 60 / 1000));
    }
}
