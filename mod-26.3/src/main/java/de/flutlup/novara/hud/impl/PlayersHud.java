package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class PlayersHud extends HudElement {
    public PlayersHud() { super("Spieler online", "Anzahl Spieler in der Tab-Liste", 0.005, 0.64, false); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        int n = mc.getConnection() != null ? mc.getConnection().getOnlinePlayers().size() : 24;
        textBox(ctx, "Spieler: " + n);
    }
}
