package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;

public class ToggleSprintModule extends Module {
    public ToggleSprintModule() {
        super("Auto-Sprint", "Du sprintest automatisch, sobald du vorwärts läufst", Category.PVP);
    }

    @Override
    public void onTick() {
        if (mc.player == null) return;
        if (mc.options.keyUp.isDown() && !mc.player.isShiftKeyDown() && !mc.player.isUsingItem()) {
            mc.options.keySprint.setDown(true);
        }
    }

    @Override
    public void onDisable() {
        if (mc.options != null) mc.options.keySprint.setDown(false);
    }
}
