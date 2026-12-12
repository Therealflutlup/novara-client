package de.flutlup.novara.emote;

import net.minecraft.client.model.ModelPart;
import net.minecraft.client.render.entity.model.BipedEntityModel;
import net.minecraft.util.math.MathHelper;

import java.util.LinkedHashMap;
import java.util.Map;

/** Alle Emotes: Name, Dauer und die Animation der Arme/Beine/Kopf. */
public final class Emotes {
    public record Def(String id, String name, float seconds, boolean loop) {}

    public static final Map<String, Def> ALL = new LinkedHashMap<>();
    static {
        def("wave", "Winken", 3f, false);
        def("clap", "Klatschen", 3f, false);
        def("think", "Nachdenken", 4f, false);
        def("cheer", "Jubeln", 3f, false);
        def("bow", "Verbeugen", 2.5f, false);
        def("facepalm", "Facepalm", 3f, false);
        def("salute", "Salutieren", 3f, false);
        def("sit", "Hinsetzen", 20f, true);
        def("zombie", "Zombie", 10f, true);
        def("dance", "Tanzen", 10f, true);
        def("dab", "Dab", 2.5f, false);
        def("flex", "Muskeln zeigen", 3f, false);
        def("spin", "Drehen", 4f, false);
        def("robot", "Roboter", 10f, true);
        def("helicopter", "Propeller", 4f, false);
    }

    private static void def(String id, String name, float s, boolean loop) { ALL.put(id, new Def(id, name, s, loop)); }

    private Emotes() {}

    private static final float PI = (float) Math.PI;

    private static void set(ModelPart p, float pitch, float yaw, float roll) { p.pitch = pitch; p.yaw = yaw; p.roll = roll; }

    /** Weiches Ein- und Ausblenden am Anfang und Ende (0..1). */
    private static float blend(float t, float dur) {
        float in = MathHelper.clamp(t / 0.25f, 0, 1), out = MathHelper.clamp((dur - t) / 0.25f, 0, 1);
        return Math.min(in, out);
    }

    private static void mix(ModelPart p, float pitch, float yaw, float roll, float k) {
        p.pitch += (pitch - p.pitch) * k;
        p.yaw += (yaw - p.yaw) * k;
        p.roll += (roll - p.roll) * k;
    }

    /** Setzt die Pose fuer Emote {@code id} nach {@code t} Sekunden. */
    public static void apply(BipedEntityModel<?> m, String id, float t) {
        Def d = ALL.get(id);
        if (d == null) return;
        float k = d.loop() ? MathHelper.clamp(t / 0.25f, 0, 1) : blend(t, d.seconds());
        float s = MathHelper.sin(t * 6f);
        switch (id) {
            case "wave" -> mix(m.rightArm, -PI * 0.85f, 0, 0.35f + MathHelper.sin(t * 11f) * 0.45f, k);
            case "clap" -> {
                float a = 0.35f + MathHelper.sin(t * 16f) * 0.3f;
                mix(m.rightArm, -1.25f, -a, 0, k);
                mix(m.leftArm, -1.25f, a, 0, k);
            }
            case "think" -> {
                mix(m.rightArm, -1.95f, -0.75f, 0, k);
                mix(m.leftArm, -0.6f, 0.6f, 0, k);
                mix(m.head, 0.25f, -0.15f, MathHelper.sin(t * 2f) * 0.08f, k);
            }
            case "cheer" -> {
                float b = MathHelper.sin(t * 12f) * 0.2f;
                mix(m.rightArm, -PI + b, 0, 0.35f, k);
                mix(m.leftArm, -PI - b, 0, -0.35f, k);
                mix(m.head, -0.3f, 0, 0, k);
            }
            case "bow" -> {
                float e = MathHelper.sin(MathHelper.clamp(t / d.seconds(), 0, 1) * PI);
                mix(m.body, 0.9f * e, 0, 0, k);
                mix(m.head, 0.9f * e + 0.2f, 0, 0, k);
                mix(m.rightArm, 0.5f * e, 0, 0.1f, k);
                mix(m.leftArm, 0.5f * e, 0, -0.1f, k);
            }
            case "facepalm" -> {
                mix(m.rightArm, -2.2f, -0.55f, 0, k);
                mix(m.head, 0.45f, 0, MathHelper.sin(t * 3f) * 0.1f, k);
            }
            case "salute" -> mix(m.rightArm, -2.5f, -0.75f, 0.1f, k);
            case "sit" -> {
                mix(m.rightLeg, -PI / 2, 0.2f, 0, k);
                mix(m.leftLeg, -PI / 2, -0.2f, 0, k);
                mix(m.rightArm, -0.45f, 0, 0.1f, k);
                mix(m.leftArm, -0.45f, 0, -0.1f, k);
            }
            case "zombie" -> {
                mix(m.rightArm, -PI / 2 + s * 0.08f, -0.05f, 0, k);
                mix(m.leftArm, -PI / 2 - s * 0.08f, 0.05f, 0, k);
                mix(m.head, 0.1f, MathHelper.sin(t * 1.5f) * 0.3f, 0.15f, k);
            }
            case "dance" -> {
                float b = MathHelper.sin(t * 8f);
                mix(m.rightArm, -1.2f - b * 0.9f, 0, 0.4f + b * 0.3f, k);
                mix(m.leftArm, -1.2f + b * 0.9f, 0, -0.4f + b * 0.3f, k);
                mix(m.rightLeg, b * 0.35f, 0, 0.05f, k);
                mix(m.leftLeg, -b * 0.35f, 0, -0.05f, k);
                mix(m.body, 0, b * 0.25f, 0, k);
                mix(m.head, 0, b * 0.3f, MathHelper.sin(t * 4f) * 0.2f, k);
            }
            case "dab" -> {
                mix(m.head, 0.65f, 0.55f, 0, k);
                mix(m.rightArm, -1.8f, 0.95f, 0, k);
                mix(m.leftArm, -2.35f, -0.4f, -0.6f, k);
            }
            case "flex" -> {
                float p = 0.12f * (0.5f + 0.5f * MathHelper.sin(t * 7f));
                mix(m.rightArm, 0, 0, 2.2f + p, k);
                mix(m.leftArm, 0, 0, -2.2f - p, k);
                mix(m.head, -0.15f, 0, 0, k);
            }
            case "spin" -> {
                mix(m.head, 0, t * 9f, 0, k);
                mix(m.rightArm, 0, 0, 1.45f, k);
                mix(m.leftArm, 0, 0, -1.45f, k);
            }
            case "robot" -> {
                int step = (int) (t * 3f) % 4;
                float ra = step == 0 ? -1.57f : step == 1 ? 0 : step == 2 ? -1.57f : -0.8f;
                float la = step == 0 ? 0 : step == 1 ? -1.57f : step == 2 ? -0.8f : -1.57f;
                mix(m.rightArm, ra, 0, 0, k);
                mix(m.leftArm, la, 0, 0, k);
                mix(m.head, 0, step % 2 == 0 ? 0.5f : -0.5f, 0, k);
            }
            case "helicopter" -> {
                mix(m.rightArm, -PI, 0, 0, k);
                m.rightArm.yaw = t * 14f;
                mix(m.leftArm, 0.1f, 0, -0.2f, k);
                mix(m.head, -0.4f, 0, 0, k);
            }
            default -> {}
        }
    }
}
