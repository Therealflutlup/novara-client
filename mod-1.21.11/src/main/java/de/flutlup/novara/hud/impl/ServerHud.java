package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.DrawContext;

public class ServerHud extends HudElement {
    public ServerHud() { super("Server-IP", "Auf welchem Server du bist", 0.005, 0.235, false); }
    @Override protected void draw(DrawContext ctx, boolean editor) {
        String s = mc.getCurrentServerEntry() != null ? mc.getCurrentServerEntry().address : "Einzelspieler";
        textBox(ctx, s);
    }
}
