package de.flutlup.novara.module.impl;

import de.flutlup.novara.NovaraClient;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ModeSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import net.minecraft.client.CameraType;
import net.minecraft.util.Mth;

public class FreelookModule extends Module {
    public final ModeSetting mode = add(new ModeSetting("Modus", "Halten", "Halten", "Umschalten"));
    public final ModeSetting view = add(new ModeSetting("Ansicht", "Dritte Person", "Dritte Person", "Von vorne", "Erste Person"));
    public final SliderSetting sens = add(new SliderSetting("Empfindlichkeit", 0.2, 3.0, 1.0, 0.1));
    public final BoolSetting scroll = add(new BoolSetting("Mausrad = Kamera-Abstand", true));
    public final BoolSetting smooth = add(new BoolSetting("Sanft zurückdrehen", true));
    public final BoolSetting invert = add(new BoolSetting("Y-Achse umkehren", false));

    private static final float RETURN_MS = 220f;
    private boolean active, returning;
    private boolean toggled;
    private boolean prevPressed;
    private CameraType savedPerspective = CameraType.FIRST_PERSON;
    private long returnStart;
    private float fromYaw, fromPitch;
    public float yaw, pitch;
    /** Kamera-Abstand in Bloecken (Vanilla: 4). */
    public float distance = 4f;

    public FreelookModule() {
        super("Freelook", "Umschauen ohne dich zu drehen – Mausrad ändert den Abstand (Standard: Linke Alt-Taste)", Category.PVP);
        setEnabled(true);
    }

    public boolean isActive() { return active; }
    /** Steuert Freelook gerade die Kamera (auch waehrend des sanften Zurueckdrehens)? */
    public boolean controlsCamera() { return active || returning; }

    @Override
    public void onTick() {
        if (mc.player == null || NovaraClient.freelookKey == null) { if (active || returning) finish(); return; }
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
        if (returning && System.nanoTime() / 1e6 - returnStart >= RETURN_MS) finish();
    }

    private void start() {
        if (!returning) {
            yaw = mc.player.getYRot();
            pitch = mc.player.getXRot();
            savedPerspective = mc.options.getCameraType();
            distance = 4f;
        }
        active = true;
        returning = false;
        CameraType want = view.is("Erste Person") ? null : view.is("Von vorne") ? CameraType.THIRD_PERSON_FRONT : CameraType.THIRD_PERSON_BACK;
        if (want != null && savedPerspective.isFirstPerson()) mc.options.setCameraType(want);
    }

    private void stop() {
        active = false;
        toggled = false;
        if (smooth.isOn()) {
            fromYaw = yaw; fromPitch = pitch;
            returnStart = (long) (System.nanoTime() / 1e6);
            returning = true;
        } else finish();
    }

    /** Sofort beenden (z. B. wenn das Spielfenster den Fokus verliert). */
    public void reset() { toggled = false; prevPressed = false; if (active || returning) finish(); }

    private void finish() {
        active = false;
        returning = false;
        toggled = false;
        mc.options.setCameraType(savedPerspective);
    }

    @Override
    public void onDisable() { if (active || returning) finish(); }

    public void look(double dx, double dy) {
        float s = (float) (0.15 * sens.get());
        yaw += (float) dx * s;
        pitch += (float) (invert.isOn() ? -dy : dy) * s;
        pitch = Mth.clamp(pitch, -90f, 90f);
    }

    /** Kamera-Drehung {yaw, pitch} oder null, wenn Freelook nicht steuert. */
    public float[] camera(float playerYaw, float playerPitch) {
        if (active) return new float[]{yaw, pitch};
        if (!returning) return null;
        float p = Math.min(1f, (float) (System.nanoTime() / 1e6 - returnStart) / RETURN_MS);
        float e = 1f - (1f - p) * (1f - p) * (1f - p);
        float dy = Mth.wrapDegrees(playerYaw - fromYaw);
        return new float[]{fromYaw + dy * e, fromPitch + (playerPitch - fromPitch) * e};
    }

    /** Mausrad waehrend Freelook: Kamera naeher/weiter. true = verbraucht. */
    public boolean onScroll(double v) {
        if (!active || !scroll.isOn() || view.is("Erste Person")) return false;
        distance = Mth.clamp(distance - (float) v * 0.6f, 1.5f, 16f);
        return true;
    }

    /** Faktor fuer den Kamera-Abstand (1 = normal). */
    public float distanceScale() { return controlsCamera() && !view.is("Erste Person") ? distance / 4f : 1f; }
}
