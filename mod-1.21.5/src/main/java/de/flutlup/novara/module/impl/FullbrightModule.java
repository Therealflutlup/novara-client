package de.flutlup.novara.module.impl;

import de.flutlup.novara.mixin.SimpleOptionAccessor;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;

public class FullbrightModule extends Module {
    private double oldGamma = 0.5;

    public FullbrightModule() {
        super("Fullbright", "Alles hell – auch in Höhlen und nachts", Category.VISUAL);
    }

    @Override
    public void onEnable() {
        if (mc.options == null) return;
        Double g = mc.options.getGamma().getValue();
        if (g != null && g <= 1.0) oldGamma = g;
        ((SimpleOptionAccessor) (Object) mc.options.getGamma()).novara$setValue(15.0);
    }

    @Override
    public void onDisable() {
        if (mc.options == null) return;
        ((SimpleOptionAccessor) (Object) mc.options.getGamma()).novara$setValue(oldGamma);
    }

    @Override
    public void onTick() {
        Double g = mc.options.getGamma().getValue();
        if (g == null || g < 14.0) onEnable();
    }
}
