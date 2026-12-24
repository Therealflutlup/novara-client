package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.SliderSetting;

/** Begrenzt die FPS, solange Minecraft nicht im Vordergrund ist – spart Strom und haelt den PC kuehl. */
public class BackgroundFpsModule extends Module {
    public final SliderSetting limit = add(new SliderSetting("FPS im Hintergrund", 10, 60, 15, 5));
    private int saved = -1;

    public BackgroundFpsModule() { super("Hintergrund-FPS", "Weniger FPS, wenn das Spielfenster nicht aktiv ist", Category.VISUAL); }

    @Override public void onTick() {
        var opt = mc.options.getMaxFps();
        if (!mc.isWindowFocused()) {
            if (saved < 0) { saved = opt.getValue(); opt.setValue(limit.getInt()); }
        } else restore();
    }

    @Override public void onDisable() { restore(); }

    private void restore() {
        if (saved >= 0) { mc.options.getMaxFps().setValue(saved); saved = -1; }
    }
}
