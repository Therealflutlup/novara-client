package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.SliderSetting;

/** FPS-Boost: senkt Sichtweite und Entity-Distanz und entsperrt das FPS-Limit.
 *  Beim Ausschalten werden die vorherigen Einstellungen wiederhergestellt. */
public class FpsBoostModule extends Module {
    public final SliderSetting viewDistance = add(new SliderSetting("Sichtweite (Chunks)", 2, 12, 6, 1));
    public final SliderSetting entityPercent = add(new SliderSetting("Entity-Distanz %", 50, 100, 50, 10));

    private Integer savedFps;
    private Integer savedView;
    private Double savedEntity;

    public FpsBoostModule() {
        super("FPS-Boost", "Mehr FPS: weniger Sichtweite und Entity-Distanz, FPS-Limit entsperrt", Category.VISUAL);
    }

    @Override
    public void onEnable() {
        if (savedFps == null) savedFps = mc.options.getMaxFps().getValue();
        if (savedView == null) savedView = mc.options.getViewDistance().getValue();
        if (savedEntity == null) savedEntity = mc.options.getEntityDistanceScaling().getValue();
        apply();
    }

    @Override
    public void onTick() {
        // Aenderungen im Modul-Menue live uebernehmen
        apply();
    }

    private void apply() {
        mc.options.getMaxFps().setValue(260); // 260 = unbegrenzt
        mc.options.getViewDistance().setValue(viewDistance.getInt());
        mc.options.getEntityDistanceScaling().setValue(entityPercent.getInt() / 100.0);
    }

    @Override
    public void onDisable() {
        if (savedFps != null) { mc.options.getMaxFps().setValue(savedFps); savedFps = null; }
        if (savedView != null) { mc.options.getViewDistance().setValue(savedView); savedView = null; }
        if (savedEntity != null) { mc.options.getEntityDistanceScaling().setValue(savedEntity); savedEntity = null; }
    }
}
