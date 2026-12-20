package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.SliderSetting;
import net.minecraft.client.resources.sounds.SimpleSoundInstance;
import net.minecraft.sounds.SoundEvents;
import net.minecraft.network.chat.Component;
import net.minecraft.ChatFormatting;

/** Erinnert dich ans Essen, bevor du nicht mehr sprinten kannst. */
public class HungerAlertModule extends Module {
    public final SliderSetting below = add(new SliderSetting("Warnen unter (Keulen)", 1, 9, 6, 1));
    private boolean warned = false;

    public HungerAlertModule() { super("Hunger-Warnung", "Warnt dich, wenn du etwas essen solltest", Category.UTILITY); }

    @Override public void onTick() {
        if (mc.player == null || mc.player.isCreative() || mc.player.isSpectator()) return;
        int food = mc.player.getFoodData().getFoodLevel();
        if (food <= below.getInt() * 2) {
            if (!warned) {
                warned = true;
                mc.player.sendOverlayMessage(Component.literal("Du hast Hunger – iss etwas!").withStyle(ChatFormatting.GOLD));
                mc.getSoundManager().play(SimpleSoundInstance.forUI(SoundEvents.PLAYER_BURP, 1.0f, 0.6f));
            }
        } else if (food > below.getInt() * 2 + 2) warned = false;
    }
}
