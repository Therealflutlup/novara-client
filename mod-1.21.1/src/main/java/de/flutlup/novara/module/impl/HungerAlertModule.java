package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.SliderSetting;
import net.minecraft.client.sound.PositionedSoundInstance;
import net.minecraft.sound.SoundEvents;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;

/** Erinnert dich ans Essen, bevor du nicht mehr sprinten kannst. */
public class HungerAlertModule extends Module {
    public final SliderSetting below = add(new SliderSetting("Warnen unter (Keulen)", 1, 9, 6, 1));
    private boolean warned = false;

    public HungerAlertModule() { super("Hunger-Warnung", "Warnt dich, wenn du etwas essen solltest", Category.UTILITY); }

    @Override public void onTick() {
        if (mc.player == null || mc.player.isCreative() || mc.player.isSpectator()) return;
        int food = mc.player.getHungerManager().getFoodLevel();
        if (food <= below.getInt() * 2) {
            if (!warned) {
                warned = true;
                mc.player.sendMessage(Text.literal("Du hast Hunger – iss etwas!").formatted(Formatting.GOLD), true);
                mc.getSoundManager().play(PositionedSoundInstance.master(SoundEvents.ENTITY_PLAYER_BURP, 1.0f, 0.6f));
            }
        } else if (food > below.getInt() * 2 + 2) warned = false;
    }
}
