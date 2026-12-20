package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.GuiGraphicsExtractor;

/** Freie Inventarplaetze – damit du beim Farmen weisst, wann es voll ist. */
public class InventoryHud extends HudElement {
    public InventoryHud() { super("Inventar-Platz", "Zeigt, wie viele Plätze im Inventar noch frei sind", 0.005, 0.34, false); }

    @Override
    protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        if (mc.player == null) { textBox(ctx, "Inventar: 12 frei"); return; }
        int free = 0;
        for (int i = 0; i < 36; i++) if (mc.player.getInventory().getItem(i).isEmpty()) free++;
        textBox(ctx, free == 0 ? "§cInventar voll!" : "Inventar: " + free + " frei");
    }
}
