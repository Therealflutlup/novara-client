package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ModeSetting;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;

public class ArmorHud extends HudElement {
    public final ModeSetting layout = add(new ModeSetting("Ausrichtung", "Senkrecht", "Senkrecht", "Waagerecht"));
    public final BoolSetting hand = add(new BoolSetting("Item in der Hand", true));
    public final BoolSetting percent = add(new BoolSetting("Haltbarkeit in %", true));
    private static final EquipmentSlot[] SLOTS = {EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET};

    public ArmorHud() { super("Rüstung", "Rüstung und Haltbarkeit", 0.88, 0.70, true); }

    /** Rechtsklick im HUD-Editor: zwischen senkrecht und waagerecht wechseln. */
    @Override public boolean rotate() { layout.cycle(1); return true; }

    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        boolean horizontal = layout.is("Waagerecht");
        if (background.isOn()) ctx.fill(0, 0, width, height, 0x90000000);
        int pos = 2, extent = 22, count = 0;
        for (int i = 0; i < SLOTS.length + (hand.isOn() ? 1 : 0); i++) {
            ItemStack stack;
            if (i < SLOTS.length) stack = mc.player != null ? mc.player.getItemBySlot(SLOTS[i]) : ItemStack.EMPTY;
            else stack = mc.player != null ? mc.player.getMainHandItem() : ItemStack.EMPTY;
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
            if (stack.isDamageableItem()) {
                int left = stack.getMaxDamage() - stack.getDamageValue();
                info = percent.isOn() ? (left * 100 / Math.max(1, stack.getMaxDamage())) + "%" : String.valueOf(left);
                float f = left / (float) Math.max(1, stack.getMaxDamage());
                col = f > 0.5f ? 0xFF55FF55 : f > 0.2f ? 0xFFFFFF55 : 0xFFFF5555;
            } else if (stack.getCount() > 1) {
                info = "x" + stack.getCount();
            }
            int tw = info.isEmpty() ? 0 : mc.font.width(info);
            if (horizontal) {
                // Nebeneinander: Item oben, Wert darunter
                int cell = Math.max(18, tw + 2);
                ctx.item(stack, pos + (cell - 16) / 2, 2);
                if (!info.isEmpty()) ctx.text(mc.font, info, pos + (cell - tw) / 2, 20, col, true);
                pos += cell + 3;
            } else {
                ctx.item(stack, 2, pos);
                if (!info.isEmpty()) ctx.text(mc.font, info, 21, pos + 4, col, true);
                extent = Math.max(extent, 24 + tw);
                pos += 18;
            }
            count++;
        }
        if (horizontal) {
            width = Math.max(22, pos - 1);
            height = 31;
        } else {
            width = extent;
            height = Math.max(18, count * 18 + 2);
        }
    }
}
