package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.SliderSetting;
import java.util.HashSet;
import java.util.Set;
import net.minecraft.ChatFormatting;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.network.chat.Component;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.world.entity.EquipmentSlot;
import net.minecraft.world.item.ItemStack;

public class DurabilityAlertModule extends Module {
    public final SliderSetting percent = add(new SliderSetting("Warnen unter %", 3, 30, 10, 1));
    private final Set<String> warned = new HashSet<>();
    private static final EquipmentSlot[] SLOTS = {EquipmentSlot.MAINHAND, EquipmentSlot.OFFHAND, EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET};

    public DurabilityAlertModule() { super("Haltbarkeits-Warnung", "Warnt, bevor Werkzeug oder Rüstung kaputtgeht", Category.UTILITY); }

    @Override public void onTick() {
        if (mc.player == null) return;
        for (EquipmentSlot slot : SLOTS) {
            ItemStack s = mc.player.getItemBySlot(slot);
            if (s.isEmpty() || !s.isDamageableItem()) continue;
            int left = s.getMaxDamage() - s.getDamageValue();
            int pct = left * 100 / Math.max(1, s.getMaxDamage());
            String key = slot.name() + ":" + s.getItem();
            if (pct <= percent.getInt()) {
                if (warned.add(key)) {
                    mc.player.displayClientMessage(Component.literal("⚠ ").withStyle(ChatFormatting.GOLD)
                            .append(s.getHoverName().copy().withStyle(ChatFormatting.WHITE))
                            .append(Component.literal(" hat nur noch " + left + " Haltbarkeit!").withStyle(ChatFormatting.GOLD)), true);
                    mc.getSoundManager().play(SimpleSoundInstance.forUI(SoundEvents.ITEM_BREAK.value(), 1.6f, 0.5f));
                }
            } else warned.remove(key);
        }
    }
}
