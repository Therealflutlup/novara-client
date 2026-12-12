package de.flutlup.novara.module.impl;

import de.flutlup.novara.NovaraClient;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ModeSetting;
import net.minecraft.client.CameraType;
import net.minecraft.util.Mth;

public class FreelookModule extends Module {
    public final ModeSetting mode = add(new ModeSetting("Modus", "Halten", "Halten", "Umschalten"));
    public final BoolSetting invert = add(new BoolSetting("Y-Achse umkehren", false));

    private boolean active;
    private boolean toggled;
    private boolean prevPressed;
    private CameraType savedPerspective = CameraType.FIRST_PERSON;
    public float yaw, pitch;

    public FreelookModule() {
        super("Freelook", "Umschauen ohne dich zu drehen (Standard: Linke Alt-Taste)", Category.PVP);
        setEnabled(true);
    }

    public boolean isActive() { return active; }

    @Override
    public void onTick() {
        if (mc.player == null || NovaraClient.freelookKey == null) return;
        boolean pressed = NovaraClient.freelookKey.isDown() && mc.gui.screen() == null;
        boolean want;
        if (mode.is("Umschalten")) {
            if (pressed && !prevPressed) toggled = !toggled;
            want = toggled;
        } else {
            want = pressed;
        }
        prevPressed = pressed;

        if (want && !active) start();
        else if (!want && active) stop();
    }

    private void start() {
        active = true;
        yaw = mc.player.getYRot();
        pitch = mc.player.getXRot();
        savedPerspective = mc.options.getCameraType();
        if (savedPerspective.isFirstPerson()) mc.options.setCameraType(CameraType.THIRD_PERSON_BACK);
    }

    private void stop() {
        active = false;
        toggled = false;
        mc.options.setCameraType(savedPerspective);
    }

    @Override
    public void onDisable() { if (active) stop(); }

    public void look(double dx, double dy) {
        yaw += (float) (dx * 0.15);
        pitch += (float) ((invert.isOn() ? -dy : dy) * 0.15);
        pitch = Mth.clamp(pitch, -90f, 90f);
    }
}
