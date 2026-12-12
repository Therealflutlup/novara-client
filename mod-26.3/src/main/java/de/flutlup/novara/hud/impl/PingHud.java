package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.multiplayer.PlayerInfo;

public class PingHud extends HudElement {
    public PingHud() { super("Ping", "Deine Verbindung zum Server", 0.005, 0.19, true); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        int ping = 0;
        if (mc.getConnection() != null && mc.player != null) {
            PlayerInfo e = mc.getConnection().getPlayerInfo(mc.player.getUUID());
            if (e != null) ping = e.getLatency();
        }
        textBox(ctx, "Ping: " + ping + " ms");
    }
}
