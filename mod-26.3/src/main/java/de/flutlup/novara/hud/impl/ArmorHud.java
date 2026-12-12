package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;

public class ArmorHud extends HudElement {
    public final BoolSetting hand = add(new BoolSetting("Item in der Hand", true));
    public final BoolSetting percent = add(new BoolSetting("Haltbarkeit in %", true));
    private static final EquipmentSlot[] SLOTS = {EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET};

    public ArmorHud() { super("Rüstung", "Rüstung und Haltbarkeit", 0.88, 0.70, true); }

    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        int y = 2;
        int w = 22;
        if (background.isOn()) ctx.fill(0, 0, width, height, 0x90000000);
        int count = 0;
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
            ctx.item(stack, 2, y);
            String info = "";
            if (stack.isDamageableItem()) {
                int left = stack.getMaxDamage() - stack.getDamageValue();
                info = percent.isOn() ? (left * 100 / Math.max(1, stack.getMaxDamage())) + "%" : String.valueOf(left);
                float f = left / (float) Math.max(1, stack.getMaxDamage());
                int col = f > 0.5f ? 0xFF55FF55 : f > 0.2f ? 0xFFFFFF55 : 0xFFFF5555;
                ctx.text(mc.font, info, 21, y + 4, col, true);
            } else if (stack.getCount() > 1) {
                info = "x" + stack.getCount();
                ctx.text(mc.font, info, 21, y + 4, textColor.color(), true);
            }
            w = Math.max(w, 24 + mc.font.width(info));
            y += 18;
            count++;
        }
        width = w;
        height = Math.max(18, count * 18 + 2);
    }
}
