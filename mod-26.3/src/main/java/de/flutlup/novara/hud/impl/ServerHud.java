package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class ServerHud extends HudElement {
    public ServerHud() { super("Server-IP", "Auf welchem Server du bist", 0.005, 0.235, false); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        String s = mc.getCurrentServer() != null ? mc.getCurrentServer().ip : "Einzelspieler";
        textBox(ctx, s);
    }
}
