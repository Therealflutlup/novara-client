package de.flutlup.novara.module;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.hud.impl.*;
import de.flutlup.novara.module.impl.*;

import java.util.ArrayList;
import java.util.List;

public final class ModuleManager {
    private static final List<Module> MODULES = new ArrayList<>();

    private ModuleManager() {}

    public static void init() {
        // HUD
        add(new FpsHud());
        add(new CpsHud());
        add(new CoordsHud());
        add(new PingHud());
        add(new KeystrokesHud());
        add(new ArmorHud());
        add(new PotionHud());
        add(new MinimapHud());
        add(new WaypointHud());
        add(new ClockHud());
        add(new ServerHud());
        add(new TpsHud());
        add(new SpeedHud());
        add(new MemoryHud());
        // Grafik
        add(new ZoomModule());
        add(new FullbrightModule());
        add(new TimeChangerModule());
        add(new WeatherModule());
        // PvP
        add(new ToggleSprintModule());
        add(new FreelookModule());
        add(new CrosshairModule());
        add(new HitboxModule());
        add(new NoHurtCamModule());
        add(new LowFireModule());
        // Werkzeuge
        add(new AutoGGModule());
        // Cosmetics
        add(new CapeModule());
        add(new BadgeModule());
    }

    private static void add(Module m) { MODULES.add(m); }

    public static List<Module> all() { return MODULES; }

    public static List<Module> byCategory(Category c) {
        List<Module> out = new ArrayList<>();
        for (Module m : MODULES) if (m.getCategory() == c) out.add(m);
        return out;
    }

    public static List<HudElement> huds() {
        List<HudElement> out = new ArrayList<>();
        for (Module m : MODULES) if (m instanceof HudElement h) out.add(h);
        return out;
    }

    @SuppressWarnings("unchecked")
    public static <T extends Module> T get(Class<T> type) {
        for (Module m : MODULES) if (type.isInstance(m)) return (T) m;
        throw new IllegalArgumentException("Modul fehlt: " + type.getSimpleName());
    }

    /** Sicherer Zugriff aus Mixins: true wenn Modul existiert und an ist. */
    public static boolean on(Class<? extends Module> type) {
        for (Module m : MODULES) if (type.isInstance(m)) return m.isEnabled();
        return false;
    }
}
