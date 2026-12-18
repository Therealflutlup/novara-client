package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ModeSetting;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.entity.EquipmentSlot;
import net.minecraft.item.ItemStack;
import net.minecraft.item.Items;

public class ArmorHud extends HudElement {
    public final ModeSetting layout = add(new ModeSetting("Ausrichtung", "Senkrecht", "Senkrecht", "Waagerecht"));
    public final ModeSetting display = add(new ModeSetting("Haltbarkeit als", "Zahl", "Zahl", "Balken", "Balken + Zahl"));
    public final BoolSetting hand = add(new BoolSetting("Item in der Hand", true));
    public final BoolSetting percent = add(new BoolSetting("Haltbarkeit in %", true));
    private static final EquipmentSlot[] SLOTS = {EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET};
    private static final int BAR_W = 30, BAR_W_H = 16;

    public ArmorHud() { super("Rüstung", "Rüstung und Haltbarkeit", 0.88, 0.70, true); }

    /** Rechtsklick im HUD-Editor: zwischen senkrecht und waagerecht wechseln. */
    @Override public boolean rotate() { layout.cycle(1); return true; }

    @Override protected void draw(DrawContext ctx, boolean editor) {
        boolean horizontal = layout.is("Waagerecht");
        boolean bar = !display.is("Zahl"), number = !display.is("Balken");
        if (background.isOn()) ctx.fill(0, 0, width, height, 0x90000000);
        int pos = 2, extent = 22, count = 0;
        for (int i = 0; i < SLOTS.length + (hand.isOn() ? 1 : 0); i++) {
            ItemStack stack;
            if (i < SLOTS.length) stack = mc.player != null ? mc.player.getEquippedStack(SLOTS[i]) : ItemStack.EMPTY;
            else stack = mc.player != null ? mc.player.getMainHandStack() : ItemStack.EMPTY;
            if (editor && stack.isEmpty()) {
                stack = switch (i) {
                    case 0 -> new ItemStack(Items.DIAMOND_HELMET);
                    case 1 -> new ItemStack(Items.DIAMOND_CHESTPLATE);
                    case 2 -> new ItemStack(Items.DIAMOND_LEGGINGS);
                    case 3 -> new ItemStack(Items.DIAMOND_BOOTS);
                    default -> new ItemStack(Items.DIAMOND_SWORD);
                };
            }
            if (stack.isEmpty()) continue;
            String info = "";
            int col = textColor.color();
            float frac = -1;
            if (stack.isDamageable()) {
                int left = stack.getMaxDamage() - stack.getDamage();
                frac = left / (float) Math.max(1, stack.getMaxDamage());
                if (editor && frac >= 1f) frac = 0.35f + 0.15f * i; // Vorschau zeigt verschiedene Stände
                info = percent.isOn() ? Math.round(frac * 100) + "%" : String.valueOf(left);
                col = barColor(frac);
            } else if (stack.getCount() > 1) {
                info = "x" + stack.getCount();
            }
            boolean showBar = bar && frac >= 0;
            String text = showBar && !number ? "" : info;
            int tw = text.isEmpty() ? 0 : mc.textRenderer.getWidth(text);
            if (horizontal) {
                // Nebeneinander: Item oben, darunter Balken und/oder Wert
                int cell = Math.max(18, tw + 2);
                ctx.drawItem(stack, pos + (cell - 16) / 2, 2);
                int y = 19;
                if (showBar) { drawBar(ctx, pos + (cell - BAR_W_H) / 2, y, BAR_W_H, frac); y += 5; }
                if (!text.isEmpty()) ctx.drawText(mc.textRenderer, text, pos + (cell - tw) / 2, y + 1, col, true);
                pos += cell + 3;
            } else {
                ctx.drawItem(stack, 2, pos);
                int x = 21;
                if (showBar) {
                    drawBar(ctx, x, pos + (text.isEmpty() ? 7 : 3), BAR_W, frac);
                    if (!text.isEmpty()) ctx.drawText(mc.textRenderer, text, x, pos + 9, col, true);
                    extent = Math.max(extent, x + Math.max(BAR_W, tw) + 3);
                } else {
                    if (!text.isEmpty()) ctx.drawText(mc.textRenderer, text, x, pos + 4, col, true);
                    extent = Math.max(extent, 24 + tw);
                }
                pos += 18;
            }
            count++;
        }
        if (horizontal) {
            width = Math.max(22, pos - 1);
            height = bar && number ? 36 : 31;
        } else {
            width = extent;
            height = Math.max(18, count * 18 + 2);
        }
    }

    private static int barColor(float f) {
        // stufenlos von rot über gelb nach grün
        f = Math.max(0, Math.min(1, f));
        int r = f < 0.5f ? 255 : (int) (255 * (1 - f) * 2);
        int g = f < 0.5f ? (int) (255 * f * 2) : 255;
        return 0xFF000000 | (r << 16) | (g << 8) | 0x40;
    }

    private static void drawBar(DrawContext ctx, int x, int y, int w, float f) {
        ctx.fill(x, y, x + w, y + 3, 0xC0101012);
        int fw = Math.max(f > 0 ? 1 : 0, Math.round((w - 2) * Math.max(0, Math.min(1, f))));
        ctx.fill(x + 1, y + 1, x + 1 + fw, y + 2, barColor(f));
    }
}
