package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.DrawContext;

import java.time.LocalTime;
import java.time.format.DateTimeFormatter;

public class ClockHud extends HudElement {
    private static final DateTimeFormatter F = DateTimeFormatter.ofPattern("HH:mm");
    public ClockHud() { super("Uhr", "Echte Uhrzeit", 0.93, 0.01, false); }
    @Override protected void draw(DrawContext ctx, boolean editor) { textBox(ctx, LocalTime.now().format(F)); }
}
