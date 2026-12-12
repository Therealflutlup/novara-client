package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ColorSetting;
import de.flutlup.novara.module.setting.ModeSetting;
import de.flutlup.novara.module.setting.SliderSetting;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class CrosshairModule extends Module {
    public final ModeSetting style = add(new ModeSetting("Form", "Kreuz", "Kreuz", "Kreuz + Punkt", "Punkt", "T-Form", "Kreis"));
    public final SliderSetting size = add(new SliderSetting("Länge", 1, 12, 5, 1));
    public final SliderSetting gap = add(new SliderSetting("Abstand", 0, 8, 2, 1));
    public final SliderSetting thickness = add(new SliderSetting("Dicke", 1, 4, 1, 1));
    public final ColorSetting color = add(new ColorSetting("Farbe", 0.33f, 0f));
    public final BoolSetting outline = add(new BoolSetting("Umrandung", true));

    public CrosshairModule() {
        super("Fadenkreuz", "Eigenes Fadenkreuz mit Form und Farbe", Category.PVP);
    }

    public void render(GuiGraphicsExtractor ctx) {
        int cx = ctx.guiWidth() / 2;
        int cy = ctx.guiHeight() / 2;
        int len = size.getInt(), g = gap.getInt(), t = thickness.getInt();
        int col = color.color();
        int half = t / 2;
        String s = style.get();

        if (s.equals("Kreis")) {
            int r = g + len;
            for (int a = 0; a < 360; a += 6) {
                double rad = Math.toRadians(a);
                int px = cx + (int) Math.round(Math.cos(rad) * r);
                int py = cy + (int) Math.round(Math.sin(rad) * r);
                rect(ctx, px - half, py - half, t, t, col);
            }
            rect(ctx, cx - half, cy - half, t, t, col);
            return;
        }
        if (!s.equals("Punkt")) {
            if (!s.equals("T-Form")) rect(ctx, cx - half, cy - g - len, t, len, col); // oben
            rect(ctx, cx - half, cy + g + 1, t, len, col);                            // unten
            rect(ctx, cx - g - len, cy - half, len, t, col);                         // links
            rect(ctx, cx + g + 1, cy - half, len, t, col);                           // rechts
        }
        if (s.equals("Punkt") || s.equals("Kreuz + Punkt")) {
            rect(ctx, cx - half, cy - half, t, t, col);
        }
    }

    private void rect(GuiGraphicsExtractor ctx, int x, int y, int w, int h, int col) {
        if (outline.isOn()) ctx.fill(x - 1, y - 1, x + w + 1, y + h + 1, 0xC0000000);
        ctx.fill(x, y, x + w, y + h, col);
    }
}
