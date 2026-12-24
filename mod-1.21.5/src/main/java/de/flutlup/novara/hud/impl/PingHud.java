package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.network.PlayerListEntry;

public class PingHud extends HudElement {
    public PingHud() { super("Ping", "Deine Verbindung zum Server", 0.005, 0.19, true); }
    @Override protected void draw(DrawContext ctx, boolean editor) {
        int ping = 0;
        if (mc.getNetworkHandler() != null && mc.player != null) {
            PlayerListEntry e = mc.getNetworkHandler().getPlayerListEntry(mc.player.getUuid());
            if (e != null) ping = e.getLatency();
        }
        textBox(ctx, "Ping: " + ping + " ms");
    }
}
