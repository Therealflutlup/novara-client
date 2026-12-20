package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import net.minecraft.network.chat.Component;
import net.minecraft.ChatFormatting;
import net.minecraft.core.BlockPos;

/** Schreibt dir beim Tod die Koordinaten in den Chat (nur fuer dich sichtbar). */
public class DeathCoordsModule extends Module {
    private boolean wasDead = false;

    public DeathCoordsModule() { super("Todes-Koordinaten", "Zeigt dir nach dem Tod, wo du gestorben bist", Category.UTILITY); }

    @Override public void onTick() {
        if (mc.player == null || mc.level == null) { wasDead = false; return; }
        boolean dead = mc.player.isDeadOrDying() || mc.player.getHealth() <= 0;
        if (dead && !wasDead) {
            BlockPos p = mc.player.blockPosition();
            String dim = mc.level.dimension().identifier().getPath().replace("the_", "").replace('_', ' ');
            mc.player.sendSystemMessage(Component.literal("☠ Gestorben bei ").withStyle(ChatFormatting.RED)
                    .append(Component.literal(p.getX() + " / " + p.getY() + " / " + p.getZ()).withStyle(ChatFormatting.WHITE))
                    .append(Component.literal(" (" + dim + ")").withStyle(ChatFormatting.GRAY)));
        }
        wasDead = dead;
    }
}
