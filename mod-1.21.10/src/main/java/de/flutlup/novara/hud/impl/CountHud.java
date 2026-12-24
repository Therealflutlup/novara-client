package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.item.Item;
import net.minecraft.item.ItemStack;

/** Zaehlt ein Item im ganzen Inventar und zeigt es mit Symbol. */
public class CountHud extends HudElement {
    private final Item item;
    private final Item[] extra;

    public CountHud(String name, String desc, double x, double y, Item item, Item... extra) {
        super(name, desc, x, y, false);
        this.item = item;
        this.extra = extra;
    }

    @Override protected void draw(DrawContext ctx, boolean editor) {
        int n = 0;
        if (mc.player != null) {
            var inv = mc.player.getInventory();
            for (int i = 0; i < inv.size(); i++) {
                ItemStack s = inv.getStack(i);
                if (s.isOf(item)) n += s.getCount();
                for (Item e : extra) if (s.isOf(e)) n += s.getCount();
            }
        }
        if (editor && n == 0) n = 12;
        String t = String.valueOf(n);
        width = 22 + mc.textRenderer.getWidth(t);
        height = 18;
        if (background.isOn()) ctx.fill(0, 0, width, height, 0x90000000);
        ctx.drawItem(new ItemStack(item), 1, 1);
        ctx.drawText(mc.textRenderer, t, 19, 5, n == 0 ? 0xFFFF5555 : textColor.color(), true);
    }
}
