package de.flutlup.novara.gui;

import de.flutlup.novara.plus.Commander;
import de.flutlup.novara.plus.Commander.Mode;
import de.flutlup.novara.plus.GPAdapter;
import de.flutlup.novara.plus.GPWorld;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import com.mojang.blaze3d.platform.InputConstants;

/** Granit+ Kommando-Ansicht: Vogelperspektive, Maus frei, Aufgaben per Klick. */
public class CommanderScreen extends GranitScreen {
    private static final Object[][] MODES = {
            {Mode.AUTO, "✦ Auto", "Klick: Stamm = fällen, Erz = abbauen, Gegner = angreifen, Boden = hingehen"},
            {Mode.CHOP, "🌲 Fällen", "Klick auf einen Baum – oder nochmal drücken: nächster Baum"},
            {Mode.MINE, "⛏ Abbauen", "Klick auf Erz/Block – oder nochmal drücken: nächstes Erz"},
            {Mode.ATTACK, "⚔ Angreifen", "Klick auf Gegner/Spieler – oder nochmal drücken: nächstes Monster"},
            {Mode.BUILD, "🏠 Haus", "Klick auf den Boden – oder nochmal drücken: hier bauen (Blöcke in die Hotbar!)"},
            {Mode.WALK, "🚶 Hingehen", "Klick auf den Boden"},
    };
    private GPWorld.Hit hover = GPWorld.Hit.NONE;
    private boolean gWasDown = true;

    public CommanderScreen() { super("Granit+", null); }

    @Override protected void init() { super.init(); if (!Commander.active()) Commander.start(GPAdapter.I); }
    @Override protected boolean frameless() { return true; }
    @Override public boolean isPauseScreen() { return false; }

    @Override
    public void tick() {
        super.tick();
        GPAdapter a = GPAdapter.I;
        double f = 0, s = 0;
        if (a.keyDown(InputConstants.KEY_W) || a.keyDown(InputConstants.KEY_UP)) f += 1;
        if (a.keyDown(InputConstants.KEY_S) || a.keyDown(InputConstants.KEY_DOWN)) f -= 1;
        if (a.keyDown(InputConstants.KEY_A) || a.keyDown(InputConstants.KEY_LEFT)) s -= 1;
        if (a.keyDown(InputConstants.KEY_D) || a.keyDown(InputConstants.KEY_RIGHT)) s += 1;
        if (f != 0 || s != 0) Commander.pan(f * 0.9, s * 0.9);
        if (a.keyDown(InputConstants.KEY_SPACE)) { Commander.panX = 0; Commander.panZ = 0; }
        if (a.keyDown(InputConstants.KEY_Q)) Commander.camYaw -= 4;
        if (a.keyDown(InputConstants.KEY_E)) Commander.camYaw += 4;
        boolean g = a.keyDown(InputConstants.KEY_G);
        if (g && !gWasDown) onClose();
        gWasDown = g;
    }

    @Override
    protected void drawPanel(GuiGraphicsExtractor ctx, int mx, int my) {
        hover = Commander.pick(mx, my, width, height);
        // oben: Titel + Status
        String top = "Granit+  ·  " + Commander.status;
        int tw0 = tw(top) + 20;
        rect(ctx, width / 2 - tw0 / 2, 6, width / 2 + tw0 / 2, 22, 0xC0101014);
        rect(ctx, width / 2 - tw0 / 2, 6, width / 2 - tw0 / 2 + 2, 22, Theme.ACCENT);
        txtS(ctx, top, width / 2 - tw0 / 2 + 10, 10, 0xFFFFFFFF);
        // Hover-Info am Mauszeiger
        if (hover.kind() != 0) {
            String what = hover.kind() == 2 ? "⚔ " + hover.name() : hover.name();
            int w = tw(what) + 8;
            rect(ctx, mx + 10, my + 8, mx + 10 + w, my + 20, 0xC0000000);
            txt(ctx, what, mx + 14, my + 10, hover.kind() == 2 ? 0xFFFF7A6A : 0xFFE0E0E0);
        }
        // unten: Aufgaben-Leiste
        int bw = 74, gap = 4, n = MODES.length + 1;
        int total = n * bw + (n - 1) * gap;
        int x = width / 2 - total / 2, y = height - 58;
        rect(ctx, x - 6, y - 6, x + total + 6, y + 26, 0xB0101014);
        String tip = null;
        for (Object[] m : MODES) {
            Mode mode = (Mode) m[0];
            boolean on = Commander.mode == mode;
            boolean hov = button(ctx, x, y, bw, 20, (String) m[1], mx, my, on ? Theme.ACCENT : 0xFF2A2B31, () -> {
                if (Commander.mode == mode) {
                    if (mode == Mode.CHOP || mode == Mode.MINE || mode == Mode.ATTACK) Commander.nearest(mode);
                    else if (mode == Mode.BUILD) Commander.buildHere();
                } else Commander.mode = mode;
            });
            if (hov) tip = (String) m[2];
            x += bw + gap;
        }
        if (button(ctx, x, y, bw, 20, "⏹ Stopp", mx, my, 0xFF8A2A2A, Commander::cancelTask)) tip = "Aufgabe abbrechen (oder Rechtsklick)";
        String hint = tip != null ? tip : "WASD/Pfeile: Kamera · Q/E drehen · Mausrad: Zoom · Leertaste: zentrieren · G/Esc: zurück";
        txtS(ctx, hint, width / 2 - tw(hint) / 2, height - 30, 0xFFB0B0B0);
        if (Commander.taskName() != null) {
            String t = "▶ " + Commander.taskName();
            txtS(ctx, t, width / 2 - tw(t) / 2, y - 18, Theme.ACCENT);
        }
    }

    @Override
    protected boolean onFreeClick(double mx, double my, int button) {
        if (button == 1) { Commander.cancelTask(); return true; }
        if (button != 0) return false;
        Commander.click(Commander.pick(mx, my, width, height));
        return true;
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        Commander.dist = Math.max(6, Math.min(40, Commander.dist - v * 1.5));
        return true;
    }

    @Override
    public void removed() { Commander.stop(); super.removed(); }
}
