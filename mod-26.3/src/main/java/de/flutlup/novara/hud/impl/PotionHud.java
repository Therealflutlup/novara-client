package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.world.effect.MobEffectInstance;

public class PotionHud extends HudElement {
    private static final String[] ROMAN = {"", "", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"};

    public PotionHud() { super("Effekte", "Aktive Trank-Effekte mit Restzeit", 0.005, 0.45, true); }

    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        List<String> l = new ArrayList<>();
        if (mc.player != null) {
            for (MobEffectInstance e : mc.player.getActiveEffects()) {
                int amp = e.getAmplifier() + 1;
                String name = e.getEffect().value().getDisplayName().getString() + (amp < ROMAN.length ? ROMAN[amp] : " " + amp);
                String time;
                if (e.isInfiniteDuration()) time = "∞";
                else {
                    int s = e.getDuration() / 20;
                    time = (s / 60) + ":" + String.format("%02d", s % 60);
                }
                l.add(name + "  §7" + time);
            }
        }
        if (l.isEmpty()) {
            if (!editor) { width = 0; height = 0; return; }
            l.add("Stärke II  §71:30");
        }
        lines(ctx, l);
    }
}
