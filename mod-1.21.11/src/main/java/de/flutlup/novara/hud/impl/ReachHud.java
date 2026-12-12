package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.util.CombatTracker;
import net.minecraft.client.gui.DrawContext;

import java.util.Locale;

public class ReachHud extends HudElement {
    public ReachHud() { super("Reichweite", "Abstand beim letzten Treffer", 0.005, 0.44, false); }
    @Override protected void draw(DrawContext ctx, boolean editor) {
        double r = editor ? 2.87 : CombatTracker.lastReach;
        boolean fresh = editor || System.currentTimeMillis() - CombatTracker.lastHitAt < 4000;
        textBox(ctx, fresh && r > 0 ? String.format(Locale.ROOT, "Reichweite: %.2f", r) : "Reichweite: –");
    }
}
