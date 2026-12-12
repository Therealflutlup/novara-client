package de.flutlup.novara.module.impl;

import de.flutlup.novara.gui.Theme;
import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import de.flutlup.novara.module.setting.SliderSetting;
import net.minecraft.client.gui.DrawContext;

/** Roter, pulsierender Bildschirmrand bei wenig Leben. */
public class LowHealthModule extends Module {
    public final SliderSetting hearts = add(new SliderSetting("Ab Herzen", 1, 10, 4, 0.5));
    public final SliderSetting strength = add(new SliderSetting("Stärke", 0.2, 1.0, 0.6, 0.05));

    public LowHealthModule() { super("Wenig-Leben-Warnung", "Roter Rand, wenn dein Leben knapp wird", Category.VISUAL); }

    public void render(DrawContext ctx) {
        if (mc.player == null || mc.player.isCreative() || mc.player.isSpectator()) return;
        float hp = mc.player.getHealth() / 2f;
        if (hp > hearts.get() || hp <= 0) return;
        float danger = 1f - hp / hearts.getFloat();
        float a = (0.35f + 0.65f * danger) * strength.getFloat() * (0.6f + 0.4f * Theme.pulse(0.9f + danger));
        int w = ctx.getScaledWindowWidth(), h = ctx.getScaledWindowHeight();
        int steps = 14;
        for (int i = 0; i < steps; i++) {
            int alpha = (int) (a * 255 * (1f - i / (float) steps) * 0.45f);
            if (alpha <= 0) continue;
            int c = (alpha << 24) | 0xC0101A;
            int t = i * 3;
            ctx.fill(t, t, w - t, t + 3, c);
            ctx.fill(t, h - t - 3, w - t, h - t, c);
            ctx.fill(t, t + 3, t + 3, h - t - 3, c);
            ctx.fill(w - t - 3, t + 3, w - t, h - t - 3, c);
        }
    }
}
