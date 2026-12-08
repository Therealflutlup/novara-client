package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.SliderSetting;

public class TimeChangerModule extends Module {
    public final SliderSetting time = add(new SliderSetting("Uhrzeit (Ticks)", 0, 24000, 6000, 500));

    public TimeChangerModule() {
        super("Zeit ändern", "Eigene Tageszeit – nur für dich sichtbar", Category.VISUAL);
    }
}
