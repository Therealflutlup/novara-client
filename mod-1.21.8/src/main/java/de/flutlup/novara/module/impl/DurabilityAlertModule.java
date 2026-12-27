package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.SliderSetting;
import net.minecraft.client.sound.PositionedSoundInstance;
import net.minecraft.entity.EquipmentSlot;
import net.minecraft.item.ItemStack;
import net.minecraft.sound.SoundEvents;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;

import java.util.HashSet;
import java.util.Set;

public class DurabilityAlertModule extends Module {
    public final SliderSetting percent = add(new SliderSetting("Warnen unter %", 3, 30, 10, 1));
    private final Set<String> warned = new HashSet<>();
    private static final EquipmentSlot[] SLOTS = {EquipmentSlot.MAINHAND, EquipmentSlot.OFFHAND, EquipmentSlot.HEAD, EquipmentSlot.CHEST, EquipmentSlot.LEGS, EquipmentSlot.FEET};

    public DurabilityAlertModule() { super("Haltbarkeits-Warnung", "Warnt, bevor Werkzeug oder Rüstung kaputtgeht", Category.UTILITY); }

    @Override public void onTick() {
        if (mc.player == null) return;
        for (EquipmentSlot slot : SLOTS) {
            ItemStack s = mc.player.getEquippedStack(slot);
            if (s.isEmpty() || !s.isDamageable()) continue;
            int left = s.getMaxDamage() - s.getDamage();
            int pct = left * 100 / Math.max(1, s.getMaxDamage());
            String key = slot.name() + ":" + s.getItem();
            if (pct <= percent.getInt()) {
                if (warned.add(key)) {
                    mc.player.sendMessage(Text.literal("⚠ ").formatted(Formatting.GOLD)
                            .append(s.getName().copy().formatted(Formatting.WHITE))
                            .append(Text.literal(" hat nur noch " + left + " Haltbarkeit!").formatted(Formatting.GOLD)), true);
                    mc.getSoundManager().play(PositionedSoundInstance.master(SoundEvents.ENTITY_ITEM_BREAK.value(), 1.6f, 0.5f));
                }
            } else warned.remove(key);
        }
    }
}
