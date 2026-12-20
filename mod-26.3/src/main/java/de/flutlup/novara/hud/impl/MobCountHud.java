package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.SliderSetting;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.monster.Enemy;

/** Wie viele Monster sind in der Naehe? */
public class MobCountHud extends HudElement {
    public final SliderSetting range = add(new SliderSetting("Umkreis", 8, 64, 24, 1));

    public MobCountHud() { super("Monster in der Nähe", "Zählt Monster im Umkreis um dich", 0.005, 0.38, false); }

    @Override
    protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        if (mc.player == null || mc.level == null) { textBox(ctx, "Monster: 3"); return; }
        double r = range.getInt(); int n = 0;
        for (Entity e : mc.level.entitiesForRendering()) if (e instanceof Enemy && e.isAlive() && e.distanceToSqr(mc.player) <= r * r) n++;
        textBox(ctx, (n > 0 ? "§c" : "") + "Monster: " + n);
    }
}
