package de.flutlup.novara.hud.impl;

import de.flutlup.novara.gui.Theme;
import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.util.CombatTracker;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.entity.LivingEntity;

import java.util.Locale;

public class TargetHud extends HudElement {
    private float shown = -1;

    public TargetHud() { super("Ziel-Anzeige", "Name und Leben deines letzten Ziels", 0.55, 0.55, false); }

    @Override protected void draw(DrawContext ctx, boolean editor) {
        LivingEntity t = CombatTracker.target;
        String name; float hp, max;
        if (t != null) { name = t.getName().getString(); hp = t.getHealth(); max = Math.max(1, t.getMaxHealth()); }
        else if (editor) { name = "Gegner"; hp = 13; max = 20; }
        else { width = 120; height = 30; shown = -1; return; }
        if (shown < 0) shown = hp;
        shown += (hp - shown) * 0.15f; // weich nachlaufender Balken
        width = Math.max(120, mc.textRenderer.getWidth(name) + 16);
        height = 30;
        ctx.fill(0, 0, width, height, 0xB0101114);
        ctx.fill(0, 0, 2, height, Theme.ACCENT);
        ctx.drawText(mc.textRenderer, name, 8, 5, 0xFFFFFFFF, true);
        int bw = width - 16;
        ctx.fill(8, 18, 8 + bw, 24, 0xFF2A2C31);
        int lag = (int) (bw * Math.min(1, shown / max));
        int cur = (int) (bw * Math.min(1, hp / max));
        ctx.fill(8, 18, 8 + lag, 24, 0xFFF5B041);
        float f = hp / max;
        ctx.fill(8, 18, 8 + cur, 24, f > 0.5f ? 0xFF3DDC84 : f > 0.25f ? 0xFFF5C542 : 0xFFE5484D);
        String v = String.format(Locale.ROOT, "%.1f", hp / 2f) + " ❤";
        ctx.drawText(mc.textRenderer, v, width - 8 - mc.textRenderer.getWidth(v), 5, 0xFFE5484D, true);
    }
}
