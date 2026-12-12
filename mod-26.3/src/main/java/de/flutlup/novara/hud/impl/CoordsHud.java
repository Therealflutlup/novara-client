package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.core.BlockPos;

public class CoordsHud extends HudElement {
    public final BoolSetting direction = add(new BoolSetting("Richtung", true));
    public final BoolSetting biome = add(new BoolSetting("Biom", true));
    public final BoolSetting nether = add(new BoolSetting("Nether-Koordinaten", false));

    public CoordsHud() { super("Koordinaten", "X/Y/Z, Richtung und Biom", 0.005, 0.10, true); }

    @Override
    protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        List<String> l = new ArrayList<>();
        if (mc.player == null || mc.level == null) {
            l.add("X: 123  Y: 64  Z: -456");
            if (direction.isOn()) l.add("Richtung: Nord (-Z)");
            lines(ctx, l);
            return;
        }
        BlockPos p = mc.player.blockPosition();
        l.add("X: " + p.getX() + "  Y: " + p.getY() + "  Z: " + p.getZ());
        if (nether.isOn()) {
            boolean inNether = mc.level.dimension().identifier().getPath().equals("the_nether");
            if (inNether) l.add("Oberwelt: " + (p.getX() * 8) + " / " + (p.getZ() * 8));
            else l.add("Nether: " + (p.getX() / 8) + " / " + (p.getZ() / 8));
        }
        if (direction.isOn()) {
            String d = switch (mc.player.getDirection()) {
                case NORTH -> "Nord (-Z)";
                case SOUTH -> "Süd (+Z)";
                case EAST -> "Ost (+X)";
                case WEST -> "West (-X)";
                default -> "?";
            };
            l.add("Richtung: " + d);
        }
        if (biome.isOn()) {
            String b = mc.level.getBiome(p).unwrapKey().map(k -> k.identifier().getPath()).orElse("?");
            l.add("Biom: " + b.replace('_', ' '));
        }
        lines(ctx, l);
    }
}
