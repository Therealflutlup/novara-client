package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.util.CombatTracker;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class ComboHud extends HudElement {
    public ComboHud() { super("Combo", "Treffer hintereinander, ohne selbst getroffen zu werden", 0.005, 0.40, false); }
    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        int c = editor ? 3 : CombatTracker.combo;
        textBox(ctx, c > 0 ? "Combo: " + c : "Combo: –");
    }
}
