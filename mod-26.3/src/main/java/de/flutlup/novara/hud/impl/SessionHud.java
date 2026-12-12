package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class SessionHud extends HudElement {
    private long joinedAt;
    private boolean inWorld;

    public SessionHud() { super("Spielzeit", "Wie lange du schon auf dem Server/der Welt bist", 0.005, 0.48, false); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        boolean now = mc.level != null;
        if (now && !inWorld) joinedAt = System.currentTimeMillis();
        inWorld = now;
        long s = editor ? 2531 : (System.currentTimeMillis() - joinedAt) / 1000;
        textBox(ctx, String.format("Spielzeit: %d:%02d:%02d", s / 3600, (s / 60) % 60, s % 60));
    }
}
