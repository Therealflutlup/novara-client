package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import net.minecraft.world.phys.BlockHitResult;
import net.minecraft.world.phys.EntityHitResult;
import net.minecraft.world.phys.HitResult;

import java.util.ArrayList;
import java.util.List;

/** Zeigt, worauf du schaust: Blockname oder Mob/Spieler mit Leben (wie Jade/WAILA). */
public class LookAtHud extends HudElement {
    public final BoolSetting blocks = add(new BoolSetting("Blöcke", true));
    public final BoolSetting health = add(new BoolSetting("Leben anzeigen", true));

    public LookAtHud() { super("Blick-Info", "Zeigt, auf welchen Block oder welches Wesen du schaust – mit Leben", 0.44, 0.02, false); }

    @Override
    protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        List<String> l = new ArrayList<>();
        if (editor || mc.player == null || mc.level == null) { l.add("Zombie"); l.add("❤ 14 / 20"); lines(ctx, l); return; }
        HitResult h = mc.hitResult;
        if (h instanceof EntityHitResult eh) {
            Entity e = eh.getEntity();
            l.add(e.getName().getString());
            if (health.isOn() && e instanceof LivingEntity le) l.add("❤ " + Math.round(le.getHealth()) + " / " + Math.round(le.getMaxHealth()));
        } else if (blocks.isOn() && h instanceof BlockHitResult bh && h.getType() == HitResult.Type.BLOCK) {
            l.add(mc.level.getBlockState(bh.getBlockPos()).getBlock().getName().getString());
        }
        if (l.isEmpty()) { width = 1; height = 1; return; }
        lines(ctx, l);
    }
}
