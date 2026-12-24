package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import net.minecraft.util.math.BlockPos;

/** Schreibt dir beim Tod die Koordinaten in den Chat (nur fuer dich sichtbar). */
public class DeathCoordsModule extends Module {
    private boolean wasDead = false;

    public DeathCoordsModule() { super("Todes-Koordinaten", "Zeigt dir nach dem Tod, wo du gestorben bist", Category.UTILITY); }

    @Override public void onTick() {
        if (mc.player == null || mc.world == null) { wasDead = false; return; }
        boolean dead = mc.player.isDead() || mc.player.getHealth() <= 0;
        if (dead && !wasDead) {
            BlockPos p = mc.player.getBlockPos();
            String dim = mc.world.getRegistryKey().getValue().getPath().replace("the_", "").replace('_', ' ');
            mc.player.sendMessage(Text.literal("☠ Gestorben bei ").formatted(Formatting.RED)
                    .append(Text.literal(p.getX() + " / " + p.getY() + " / " + p.getZ()).formatted(Formatting.WHITE))
                    .append(Text.literal(" (" + dim + ")").formatted(Formatting.GRAY)), false);
        }
        wasDead = dead;
    }
}
