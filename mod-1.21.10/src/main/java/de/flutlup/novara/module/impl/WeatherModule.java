package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.ModeSetting;

public class WeatherModule extends Module {
    public final ModeSetting weather = add(new ModeSetting("Wetter", "Klar", "Klar", "Regen", "Gewitter"));

    public WeatherModule() {
        super("Wetter ändern", "Eigenes Wetter – nur für dich sichtbar", Category.VISUAL);
    }

    public float rain() { return weather.is("Klar") ? 0f : 1f; }
    public float thunder() { return weather.is("Gewitter") ? 1f : 0f; }
}
