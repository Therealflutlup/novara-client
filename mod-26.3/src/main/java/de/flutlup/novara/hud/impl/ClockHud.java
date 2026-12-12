package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class ClockHud extends HudElement {
    private static final DateTimeFormatter F = DateTimeFormatter.ofPattern("HH:mm");
    public ClockHud() { super("Uhr", "Echte Uhrzeit", 0.93, 0.01, false); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) { textBox(ctx, LocalTime.now().format(F)); }
}
