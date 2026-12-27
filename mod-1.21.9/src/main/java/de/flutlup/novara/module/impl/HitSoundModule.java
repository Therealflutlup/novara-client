package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.ModeSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import de.flutlup.novara.util.CombatTracker;
import net.minecraft.client.sound.PositionedSoundInstance;
import net.minecraft.sound.SoundEvents;

public class HitSoundModule extends Module {
    public final ModeSetting sound = add(new ModeSetting("Klang", "Ding", "Ding", "Pling", "Glocke", "Treffer"));
    public final SliderSetting pitch = add(new SliderSetting("Tonhöhe", 0.5, 2.0, 1.2, 0.05));
    public final SliderSetting volume = add(new SliderSetting("Lautstärke", 0.1, 1.0, 0.6, 0.05));

    public HitSoundModule() {
        super("Treffer-Sound", "Spielt bei jedem eigenen Treffer einen Klang ab", Category.PVP);
        CombatTracker.onHit(this::play);
    }

    private void play() {
        if (!isEnabled()) return;
        float p = pitch.getFloat(), v = volume.getFloat();
        var sm = mc.getSoundManager();
        switch (sound.get()) {
            case "Pling" -> sm.play(PositionedSoundInstance.master(SoundEvents.BLOCK_NOTE_BLOCK_PLING.value(), p, v));
            case "Glocke" -> sm.play(PositionedSoundInstance.master(SoundEvents.BLOCK_NOTE_BLOCK_BELL.value(), p, v));
            case "Treffer" -> sm.play(PositionedSoundInstance.master(SoundEvents.ENTITY_ARROW_HIT_PLAYER, p, v));
            default -> sm.play(PositionedSoundInstance.master(SoundEvents.ENTITY_EXPERIENCE_ORB_PICKUP, p, v));
        }
    }
}
