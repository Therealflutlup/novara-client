package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ColorSetting;
import de.flutlup.novara.module.setting.ModeSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class CrosshairModule extends Module {
    public final ModeSetting style = add(new ModeSetting("Form", "Kreuz", "Kreuz", "Kreuz + Punkt", "Punkt", "T-Form", "Kreis", "Kreis + Punkt", "X", "Pfeil", "Klammern", "Quadrat"));
    public final SliderSetting size = add(new SliderSetting("Länge", 1, 12, 5, 1));
    public final SliderSetting gap = add(new SliderSetting("Abstand", 0, 8, 2, 1));
    public final SliderSetting thickness = add(new SliderSetting("Dicke", 1, 4, 1, 1));
    public final ColorSetting color = add(new ColorSetting("Farbe", 0.33f, 0f));
    public final BoolSetting outline = add(new BoolSetting("Umrandung", true));
    public final BoolSetting targetColor = add(new BoolSetting("Farbe bei Ziel", true));
    public final ColorSetting target = add(new ColorSetting("Zielfarbe", 0f, 0.85f));
    public final BoolSetting dynamic = add(new BoolSetting("Dynamisch (Laufen)", false));
    public final BoolSetting cooldown = add(new BoolSetting("Angriffs-Anzeige", true));

    private float spread;

    public CrosshairModule() {
        super("Fadenkreuz", "Eigenes Fadenkreuz mit Form, Farbe und Zielerkennung", Category.PVP);
    }

    public void render(GuiGraphicsExtractor ctx) {
        int cx = ctx.guiWidth() / 2;
        int cy = ctx.guiHeight() / 2;
        int len = size.getInt(), t = thickness.getInt();
        boolean onTarget = mc.player != null && mc.crosshairPickEntity != null;
        int col = targetColor.isOn() && onTarget ? target.color() : color.color();
        int half = t / 2;

        // Beim Laufen weiter auseinander, weich animiert
        float want = 0;
        if (dynamic.isOn() && mc.player != null) {
            var vel = mc.player.getDeltaMovement();
            double speed = Math.sqrt(vel.x * vel.x + vel.z * vel.z);
            want = (float) Math.min(6, speed * 18) + (mc.player.isSprinting() ? 1.5f : 0);
        }
        spread += (want - spread) * 0.25f;
        int g = gap.getInt() + Math.round(spread);
        String s = style.get();

        switch (s) {
            case "Kreis", "Kreis + Punkt" -> {
                int r = g + len;
                for (int a = 0; a < 360; a += 6) {
                    double rad = Math.toRadians(a);
                    rect(ctx, cx + (int) Math.round(Math.cos(rad) * r) - half, cy + (int) Math.round(Math.sin(rad) * r) - half, t, t, col);
                }
                if (s.equals("Kreis + Punkt")) rect(ctx, cx - half, cy - half, t, t, col);
            }
            case "X" -> {
                for (int i = g + 1; i <= g + len; i++) {
                    rect(ctx, cx + i - half, cy + i - half, t, t, col);
                    rect(ctx, cx - i - half, cy + i - half, t, t, col);
                    rect(ctx, cx + i - half, cy - i - half, t, t, col);
                    rect(ctx, cx - i - half, cy - i - half, t, t, col);
                }
            }
            case "Pfeil" -> {
                rect(ctx, cx - half, cy - half, t, t, col);
                for (int i = 1; i <= len; i++) {
                    rect(ctx, cx - i - half, cy + g + i - half, t, t, col);
                    rect(ctx, cx + i - half, cy + g + i - half, t, t, col);
                }
            }
            case "Klammern" -> {
                int o = g + len;
                rect(ctx, cx - o - t, cy - len, t, len * 2 + 1, col);
                rect(ctx, cx - o - t, cy - len, Math.max(2, len / 2), t, col);
                rect(ctx, cx - o - t, cy + len + 1 - t, Math.max(2, len / 2), t, col);
                rect(ctx, cx + o + 1, cy - len, t, len * 2 + 1, col);
                rect(ctx, cx + o + 1 + t - Math.max(2, len / 2), cy - len, Math.max(2, len / 2), t, col);
                rect(ctx, cx + o + 1 + t - Math.max(2, len / 2), cy + len + 1 - t, Math.max(2, len / 2), t, col);
                rect(ctx, cx - half, cy - half, t, t, col);
            }
            case "Quadrat" -> {
                int o = g + Math.max(1, len / 2);
                rect(ctx, cx - o, cy - o, o * 2 + 1, t, col);
                rect(ctx, cx - o, cy + o + 1 - t, o * 2 + 1, t, col);
                rect(ctx, cx - o, cy - o, t, o * 2 + 1, col);
                rect(ctx, cx + o + 1 - t, cy - o, t, o * 2 + 1, col);
            }
            default -> {
                if (!s.equals("Punkt")) {
                    if (!s.equals("T-Form")) rect(ctx, cx - half, cy - g - len, t, len, col); // oben
                    rect(ctx, cx - half, cy + g + 1, t, len, col);                            // unten
                    rect(ctx, cx - g - len, cy - half, len, t, col);                         // links
                    rect(ctx, cx + g + 1, cy - half, len, t, col);                           // rechts
                }
                if (s.equals("Punkt") || s.equals("Kreuz + Punkt")) rect(ctx, cx - half, cy - half, t, t, col);
            }
        }

        flush(ctx);

        // Angriffs-Abklingzeit als kleiner Balken (ersetzt die Vanilla-Anzeige, die sonst fehlt)
        if (cooldown.isOn() && mc.player != null) {
            float p = mc.player.getAttackStrengthScale(0f);
            if (p < 1f) {
                int bw = 16, by = cy + g + len + 4;
                ctx.fill(cx - bw / 2 - 1, by - 1, cx + bw / 2 + 1, by + 2, 0xC0000000);
                ctx.fill(cx - bw / 2, by, cx - bw / 2 + Math.round(bw * p), by + 1, col);
            }
        }
    }

    // Erst alle Umrandungen, dann alle Flaechen – sonst ueberdecken sich schraege Formen gegenseitig
    private final java.util.ArrayList<int[]> parts = new java.util.ArrayList<>();

    private void rect(GuiGraphicsExtractor ctx, int x, int y, int w, int h, int col) {
        parts.add(new int[]{x, y, w, h, col});
    }

    private void flush(GuiGraphicsExtractor ctx) {
        if (outline.isOn()) for (int[] p : parts) ctx.fill(p[0] - 1, p[1] - 1, p[0] + p[2] + 1, p[1] + p[3] + 1, 0xC0000000);
        for (int[] p : parts) ctx.fill(p[0], p[1], p[0] + p[2], p[1] + p[3], p[4]);
        parts.clear();
    }
}
