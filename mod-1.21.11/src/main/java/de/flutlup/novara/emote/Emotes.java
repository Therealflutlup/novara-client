package de.flutlup.novara.emote;

import java.util.LinkedHashMap;
import java.util.Map;
import net.minecraft.client.model.ModelPart;
import net.minecraft.client.render.entity.model.BipedEntityModel;
import net.minecraft.util.math.MathHelper;

/**
 * Alle Emotes: Name, Dauer und die Animation der Arme/Beine/Kopf.
 * Jede Animation hat einen weichen Einstieg (Ease-In-Out), mehrere Phasen und einen weichen Ausstieg.
 */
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
        def("sit", "Hinsetzen", 7200f, true); // bleibt sitzen, bis man sich bewegt
        def("zombie", "Zombie", 10f, true);
        def("dance", "Tanzen", 10f, true);
        def("dab", "Dab", 2.5f, false);
        def("flex", "Muskeln zeigen", 3f, false);
        def("spin", "Drehen", 4f, false);
        def("robot", "Roboter", 10f, true);
        def("helicopter", "Propeller", 4f, false);
        def("selfie", "Selfie", 3.2f, false);
        def("silvester", "Silvester", 5f, false);
    }

    private static void def(String id, String name, float s, boolean loop) { ALL.put(id, new Def(id, name, s, loop)); }

    private Emotes() {}

    private static final float PI = (float) Math.PI;

    /** Weiche Kurve 0..1 -> 0..1 (langsam an, langsam aus). */
    private static float ease(float x) {
        x = MathHelper.clamp(x, 0, 1);
        return x * x * (3 - 2 * x);
    }

    /** Snappige Kurve: schnell hin, sanft auslaufen. */
    private static float out(float x) {
        x = MathHelper.clamp(x, 0, 1);
        float i = 1 - x;
        return 1 - i * i * i;
    }

    /** Ein- und Ausblenden (0..1). */
    private static float blend(float t, float dur, boolean loop) {
        float fadeIn = ease(t / 0.35f);
        if (loop) return fadeIn;
        return Math.min(fadeIn, ease((dur - t) / 0.4f));
    }

    /** Wert, der zwischen Schluesselbildern weich wechselt: keys = {zeit, wert, zeit, wert, ...}. */
    private static float keys(float t, float... k) {
        if (t <= k[0]) return k[1];
        for (int i = 0; i + 3 < k.length; i += 2) {
            if (t <= k[i + 2]) return MathHelper.lerp(ease((t - k[i]) / (k[i + 2] - k[i])), k[i + 1], k[i + 3]);
        }
        return k[k.length - 1];
    }

    private static void mix(ModelPart p, float pitch, float yaw, float roll, float k) {
        p.pitch += (pitch - p.pitch) * k;
        p.yaw += (yaw - p.yaw) * k;
        p.roll += (roll - p.roll) * k;
    }

    private static void mixPos(ModelPart p, float x, float y, float z, float k) {
        p.originX += (x - p.originX) * k;
        p.originY += (y - p.originY) * k;
        p.originZ += (z - p.originZ) * k;
    }

    /** Ganze Figur nach unten (positiv) oder oben (negativ) verschieben. */
    private static void lift(BipedEntityModel<?> m, float dy, float k) {
        mixPos(m.head, m.head.originX, dy, m.head.originZ, k);
        mixPos(m.body, m.body.originX, dy, m.body.originZ, k);
        mixPos(m.rightArm, m.rightArm.originX, 2 + dy, m.rightArm.originZ, k);
        mixPos(m.leftArm, m.leftArm.originX, 2 + dy, m.leftArm.originZ, k);
        mixPos(m.rightLeg, m.rightLeg.originX, 12 + dy, m.rightLeg.originZ, k);
        mixPos(m.leftLeg, m.leftLeg.originX, 12 + dy, m.leftLeg.originZ, k);
    }

    /** Ganze Figur um die Hochachse drehen (Teile duerfen dafuer keine Seitwaerts-Neigung haben). */
    private static void turn(BipedEntityModel<?> m, float a, float k) {
        float c = MathHelper.cos(a), s = MathHelper.sin(a);
        ModelPart[] parts = {m.head, m.body, m.rightArm, m.leftArm, m.rightLeg, m.leftLeg};
        float[] px = {0, 0, -5, 5, -1.9f, 1.9f};
        for (int i = 0; i < parts.length; i++) {
            ModelPart p = parts[i];
            float x = px[i] * c, z = -px[i] * s;
            mixPos(p, x, p.originY, z, k);
            p.yaw += a * k;
        }
    }

    /** Oberkoerper in der Huefte nach vorne beugen (Kopf und Arme wandern mit). */
    private static void bend(BipedEntityModel<?> m, float a, float k) {
        float c = MathHelper.cos(a), s = MathHelper.sin(a);
        mixPos(m.body, 0, 12 - 12 * c, -12 * s, k);
        mixPos(m.head, 0, 12 - 12 * c, -12 * s, k);
        mixPos(m.rightArm, -5, 12 - 10 * c, -10 * s, k);
        mixPos(m.leftArm, 5, 12 - 10 * c, -10 * s, k);
        m.body.pitch += (a - m.body.pitch) * k;
    }

    /** Setzt die Pose fuer Emote {@code id} nach {@code t} Sekunden. */
    public static void apply(BipedEntityModel<?> m, String id, float t) {
        Def d = ALL.get(id);
        if (d == null) return;
        float k = blend(t, d.seconds(), d.loop());
        switch (id) {
            case "wave" -> {
                float up = out(t / 0.45f);
                float w = MathHelper.sin(t * 10f) * 0.5f * ease((t - 0.3f) / 0.3f);
                mix(m.rightArm, -PI * 0.82f * up, -0.1f, -0.3f * up + w, k);
                mix(m.leftArm, 0.08f, 0, -0.08f, k);
                mix(m.head, -0.1f, -0.25f, MathHelper.sin(t * 5f) * 0.08f, k);
                mix(m.body, 0, -0.1f, MathHelper.sin(t * 5f) * 0.03f, k);
            }
            case "clap" -> {
                float c = Math.abs(MathHelper.sin(t * 7.5f));
                float a = 0.12f + (1 - c) * 0.55f;
                mix(m.rightArm, -1.3f, -a, 0, k);
                mix(m.leftArm, -1.3f, a, 0, k);
                mix(m.head, 0.1f + c * 0.08f, 0, 0, k);
                lift(m, c * 0.5f, k);
            }
            case "think" -> {
                float tap = Math.max(0, MathHelper.sin(t * 4f)) * 0.08f;
                mix(m.rightArm, -2.05f + tap, -0.7f, 0.05f, k);
                mix(m.leftArm, -0.75f, 0.75f, 0, k);
                mix(m.head, keys(t, 0f, 0.1f, 1.5f, 0.3f, 2.5f, 0.15f, 4f, 0.3f), keys(t, 0f, -0.1f, 1.8f, -0.4f, 3f, 0.25f), MathHelper.sin(t * 1.6f) * 0.1f, k);
                mix(m.body, 0.05f, 0, 0, k);
            }
            case "cheer" -> {
                float b = MathHelper.sin(t * 9f);
                float jump = Math.max(0, b);
                mix(m.rightArm, -PI + 0.15f - jump * 0.25f, 0, -0.3f - jump * 0.15f, k);
                mix(m.leftArm, -PI + 0.15f - jump * 0.25f, 0, 0.3f + jump * 0.15f, k);
                mix(m.head, -0.35f - jump * 0.1f, 0, 0, k);
                mix(m.rightLeg, -jump * 0.2f, 0, 0.06f, k);
                mix(m.leftLeg, -jump * 0.2f, 0, -0.06f, k);
                lift(m, -jump * 2.5f, k);
            }
            case "bow" -> {
                float e = keys(t, 0f, 0f, 0.8f, 1f, 1.6f, 1f, 2.3f, 0f);
                bend(m, 0.8f * e, k);
                mix(m.head, 0.8f * e + 0.25f * e, 0, 0, k);
                mix(m.rightArm, 0.8f * e + 0.15f, 0, 0.05f, k);
                mix(m.leftArm, 0.8f * e - 0.9f * e, 0.5f * e, -0.05f, k);
            }
            case "facepalm" -> {
                float hit = out(t / 0.35f);
                float shake = MathHelper.sin(t * 7f) * 0.12f * ease((t - 0.4f) / 0.3f);
                mix(m.rightArm, -2.25f * hit, -0.6f, 0, k);
                mix(m.head, 0.45f * hit, shake, 0, k);
                mix(m.body, 0.12f * hit, shake * 0.5f, 0, k);
                mix(m.leftArm, 0.1f, 0, -0.1f, k);
            }
            case "salute" -> {
                float snap = out(t / 0.25f);
                mix(m.rightArm, -2.45f * snap, -0.8f, 0.1f, k);
                mix(m.head, -0.08f, 0, 0, k);
                mix(m.leftArm, 0, 0, -0.03f, k);
                mix(m.rightLeg, 0, 0, 0.02f, k);
                mix(m.leftLeg, 0, 0, -0.02f, k);
            }
            case "sit" -> {
                float breathe = MathHelper.sin(t * 1.8f) * 0.03f;
                lift(m, 10, k);
                mix(m.rightLeg, -PI / 2, 0.22f, 0, k);
                mix(m.leftLeg, -PI / 2, -0.22f, 0, k);
                mix(m.rightArm, -0.65f + breathe, 0, 0.15f, k);
                mix(m.leftArm, -0.65f + breathe, 0, -0.15f, k);
                mix(m.head, breathe, MathHelper.sin(t * 0.5f) * 0.35f, 0, k);
                mix(m.body, -0.05f, 0, 0, k);
            }
            case "zombie" -> {
                float step = MathHelper.sin(t * 3f);
                mix(m.rightArm, -PI / 2 + step * 0.12f, -0.05f, 0.05f, k);
                mix(m.leftArm, -PI / 2 - step * 0.12f, 0.05f, -0.05f, k);
                mix(m.rightLeg, step * 0.35f, 0, 0.03f, k);
                mix(m.leftLeg, -step * 0.35f, 0, -0.03f, k);
                mix(m.head, 0.15f + MathHelper.sin(t * 1.4f) * 0.1f, MathHelper.sin(t * 1.1f) * 0.35f, 0.25f, k);
                mix(m.body, 0.08f, step * 0.06f, MathHelper.sin(t * 1.5f) * 0.05f, k);
                lift(m, Math.abs(step) * 0.6f, k);
            }
            case "dance" -> {
                float beat = t * 7f;
                float b = MathHelper.sin(beat), bounce = Math.abs(MathHelper.sin(beat));
                int move = (int) (t / 2.5f) % 3; // drei Tanzschritte im Wechsel
                if (move == 0) {
                    mix(m.rightArm, -1.0f - b * 1.1f, 0, 0.35f, k);
                    mix(m.leftArm, -1.0f + b * 1.1f, 0, -0.35f, k);
                } else if (move == 1) {
                    mix(m.rightArm, -PI + 0.2f, 0, -0.4f - b * 0.4f, k);
                    mix(m.leftArm, -0.3f, 0, -0.9f - b * 0.4f, k);
                } else {
                    mix(m.rightArm, -0.4f, 0, 1.2f + b * 0.35f, k);
                    mix(m.leftArm, -0.4f, 0, -1.2f + b * 0.35f, k);
                }
                mix(m.rightLeg, Math.max(0, b) * -0.55f, 0, 0.08f, k);
                mix(m.leftLeg, Math.max(0, -b) * -0.55f, 0, -0.08f, k);
                mix(m.body, 0, b * 0.22f, 0, k);
                mix(m.head, -0.05f + bounce * 0.12f, b * 0.3f, MathHelper.sin(beat * 0.5f) * 0.18f, k);
                lift(m, bounce * 1.2f, k);
            }
            case "dab" -> {
                float e = out(t / 0.22f);
                mix(m.head, 0.7f * e, 0.6f * e, 0.1f * e, k);
                mix(m.rightArm, -1.6f * e, -0.95f * e, 0, k);
                mix(m.leftArm, -2.4f * e, -0.35f, 0.65f * e, k);
                mix(m.body, 0.12f * e, 0.15f * e, 0, k);
                mix(m.rightLeg, 0, 0, 0.12f * e, k);
                mix(m.leftLeg, 0, 0, -0.08f * e, k);
            }
            case "flex" -> {
                float pump = ease(0.5f + 0.5f * MathHelper.sin(t * 6f));
                mix(m.rightArm, -0.3f * pump, -0.3f, 2.0f + pump * 0.35f, k);
                mix(m.leftArm, -0.3f * pump, 0.3f, -2.0f - pump * 0.35f, k);
                mix(m.head, -0.2f, MathHelper.sin(t * 2f) * 0.2f, 0, k);
                mix(m.body, -0.08f * pump, 0, 0, k);
                mix(m.rightLeg, 0, 0, 0.1f, k);
                mix(m.leftLeg, 0, 0, -0.1f, k);
            }
            case "spin" -> {
                // zwei volle Drehungen mit Anlauf und Abbremsen
                float a = ease(MathHelper.clamp((t - 0.3f) / 3.2f, 0, 1)) * PI * 4f;
                mix(m.rightArm, -1.35f, -0.45f, 0, k);
                mix(m.leftArm, -1.35f, 0.45f, 0, k);
                mix(m.head, -0.15f, 0, 0, k);
                m.head.roll = 0; m.body.roll = 0; m.rightLeg.roll = 0; m.leftLeg.roll = 0;
                turn(m, a, 1f);
                lift(m, -Math.abs(MathHelper.sin(a * 0.5f)) * 1.5f, k);
            }
            case "robot" -> {
                // abgehackte Schritte mit kurzer Bewegung dazwischen
                float ph = t * 2.5f;
                int step = (int) ph % 4;
                float f = out((ph - (int) ph) / 0.35f);
                float[] ra = {-1.57f, 0, -1.57f, -0.8f}, la = {0, -1.57f, -0.8f, -1.57f}, hy = {0.5f, -0.5f, 0, 0.5f};
                int prev = (step + 3) % 4;
                mix(m.rightArm, MathHelper.lerp(f, ra[prev], ra[step]), 0, 0, k);
                mix(m.leftArm, MathHelper.lerp(f, la[prev], la[step]), 0, 0, k);
                mix(m.head, 0, MathHelper.lerp(f, hy[prev], hy[step]), 0, k);
                mix(m.rightLeg, step % 2 == 0 ? -0.25f * f : 0, 0, 0, k);
                mix(m.leftLeg, step % 2 == 1 ? -0.25f * f : 0, 0, 0, k);
                mix(m.body, 0, MathHelper.lerp(f, hy[prev], hy[step]) * 0.3f, 0, k);
            }
            case "helicopter" -> {
                float spin = ease(MathHelper.clamp(t / 1.2f, 0, 1)) * 18f;
                mix(m.rightArm, -PI, 0, 0, k);
                m.rightArm.yaw = t * spin;
                mix(m.leftArm, 0.15f, 0, -0.25f, k);
                mix(m.head, -0.45f, 0, 0, k);
                float hover = ease((t - 1.2f) / 0.8f) * ease((d.seconds() - t) / 0.6f);
                lift(m, -hover * (2.5f + MathHelper.sin(t * 5f) * 0.8f), k);
                mix(m.rightLeg, hover * -0.15f, 0, 0.1f * hover, k);
                mix(m.leftLeg, hover * 0.1f, 0, -0.1f * hover, k);
            }
            case "selfie" -> {
                float up = out(t / 0.4f);
                float bob = (float) Math.sin(t * 3.2f) * 0.05f;
                mix(m.rightArm, -1.75f * up + bob, -0.55f, 0.18f, k);   // Arm hoch nach vorne (Handy)
                mix(m.leftArm, -0.55f * up, 0.28f, -0.22f, k);          // linker Arm hoch (Peace)
                mix(m.head, -0.18f, -0.33f, 0.14f, k);                  // Kopf zum Handy geneigt
                mix(m.body, 0, -0.18f, 0.04f, k);                       // leicht gedreht
            }
            case "silvester" -> {
                float party = ease((t - 0.7f) / 0.6f);                  // hochfahren
                float j = Math.max(0f, (float) Math.sin(t * 7f));       // Huepfer/Jubel
                mix(m.rightArm, (-PI + 0.15f) * party - 0.2f, 0, -0.35f - j * 0.2f, k);
                mix(m.leftArm,  (-PI + 0.15f) * party + 0.2f, 0, 0.35f + j * 0.2f, k);
                mix(m.head, -0.45f * party, (float) Math.sin(t * 2.2f) * 0.2f, 0, k);   // nach oben zum Feuerwerk
                mix(m.body, -0.06f * party, 0, (float) Math.sin(t * 6f) * 0.05f, k);
                mix(m.rightLeg, -j * 0.18f, 0, 0.06f, k);
                mix(m.leftLeg, -j * 0.18f, 0, -0.06f, k);
                lift(m, -j * 1.6f * party, k);
            }
            default -> {}
        }
    }
}
