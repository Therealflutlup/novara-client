package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.world.item.Item;
import net.minecraft.world.item.ItemStack;

/** Zaehlt ein Item im ganzen Inventar und zeigt es mit Symbol. */
public class CountHud extends HudElement {
    private final Item item;
    private final Item[] extra;

    public CountHud(String name, String desc, double x, double y, Item item, Item... extra) {
        super(name, desc, x, y, false);
        this.item = item;
        this.extra = extra;
    }

    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        int n = 0;
        if (mc.player != null) {
            var inv = mc.player.getInventory();
            for (int i = 0; i < inv.getContainerSize(); i++) {
                ItemStack s = inv.getItem(i);
                if (s.is(item)) n += s.getCount();
                for (Item e : extra) if (s.is(e)) n += s.getCount();
            }
        }
        if (editor && n == 0) n = 12;
        String t = String.valueOf(n);
        width = 22 + mc.font.width(t);
        height = 18;
        if (background.isOn()) ctx.fill(0, 0, width, height, 0x90000000);
        ctx.item(new ItemStack(item), 1, 1);
        ctx.text(mc.font, t, 19, 5, n == 0 ? 0xFFFF5555 : textColor.color(), true);
    }
}
