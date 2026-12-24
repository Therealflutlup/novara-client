package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.DrawContext;

public class PlayersHud extends HudElement {
    public PlayersHud() { super("Spieler online", "Anzahl Spieler in der Tab-Liste", 0.005, 0.64, false); }
    @Override protected void draw(DrawContext ctx, boolean editor) {
        int n = mc.getNetworkHandler() != null ? mc.getNetworkHandler().getPlayerList().size() : 24;
        textBox(ctx, "Spieler: " + n);
    }
}
