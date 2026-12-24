package de.flutlup.novara.module.impl;

import de.flutlup.novara.NovaraClient;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.SliderSetting;

public class ZoomModule extends Module {
    public final SliderSetting factor = add(new SliderSetting("Zoom-Stärke", 2, 15, 4, 0.5));
    public final BoolSetting smoothCamera = add(new BoolSetting("Weiche Kamera", true));
    public final BoolSetting scroll = add(new BoolSetting("Mausrad ändert Zoom", true));
    public final BoolSetting animation = add(new BoolSetting("Animation", true));

    private double current = 1.0;
    private double scrollFactor = -1;
    private long lastFrame = System.nanoTime();
    private boolean wasActive;
    private boolean savedSmooth;

    public ZoomModule() {
        super("Zoom", "Taste halten zum Heranzoomen (Standard: C)", Category.VISUAL);
        setEnabled(true);
    }

    public boolean isActive() {
        return isEnabled() && mc.currentScreen == null && NovaraClient.zoomKey != null && NovaraClient.zoomKey.isPressed();
    }

    @Override
    public void onTick() {
        boolean active = isActive();
        if (active && !wasActive) {
            scrollFactor = factor.get();
            if (smoothCamera.isOn()) {
                savedSmooth = mc.options.smoothCameraEnabled;
                mc.options.smoothCameraEnabled = true;
            }
        } else if (!active && wasActive) {
            if (smoothCamera.isOn()) mc.options.smoothCameraEnabled = savedSmooth;
        }
        wasActive = active;
    }

    /** Wird beim Scrollen waehrend des Zooms aufgerufen. */
    public void onScroll(double amount) {
        if (scrollFactor < 0) scrollFactor = factor.get();
        scrollFactor = Math.max(1.5, Math.min(50, scrollFactor * (amount > 0 ? 1.25 : 0.8)));
    }

    /** Teiler fuer das Sichtfeld (1 = kein Zoom). */
    public double getDivisor() {
        long now = System.nanoTime();
        double dt = Math.min(0.1, (now - lastFrame) / 1_000_000_000.0);
        lastFrame = now;
        double target = isActive() ? (scrollFactor > 0 ? scrollFactor : factor.get()) : 1.0;
        if (!animation.isOn()) current = target;
        else current += (target - current) * Math.min(1.0, dt * 14.0);
        if (Math.abs(current - target) < 0.001) current = target;
        return current;
    }
}
