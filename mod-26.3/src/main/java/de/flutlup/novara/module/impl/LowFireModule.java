package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.SliderSetting;

public class LowFireModule extends Module {
    public final SliderSetting height = add(new SliderSetting("Absenken", 0.0, 0.6, 0.3, 0.05));

    public LowFireModule() {
        super("Niedriges Feuer", "Feuer-Overlay verdeckt weniger vom Bildschirm", Category.PVP);
    }
}
