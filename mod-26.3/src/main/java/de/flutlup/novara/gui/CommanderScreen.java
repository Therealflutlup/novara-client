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
            {Mode.CHOP, "Fällen", "Baum anklicken"},
            {Mode.MINE, "Abbauen", "Erz oder Block anklicken"},
            {Mode.ATTACK, "Angreifen", "Gegner oder Spieler anklicken"},
            {Mode.BUILD, "Haus", "Boden anklicken (Blöcke in die Hotbar)"},
            {Mode.WALK, "Gehen", "Boden anklicken"},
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
        // oben: nur waehrend einer Aufgabe
        if (!Commander.status.isEmpty() || Commander.taskName() != null) {
            String top = Commander.status.isEmpty() ? Commander.taskName() : Commander.status;
            int tw0 = tw(top) + 12;
            rect(ctx, width / 2 - tw0 / 2, 4, width / 2 + tw0 / 2, 16, 0xA0101014);
            txtS(ctx, top, width / 2 - tw0 / 2 + 6, 6, 0xFFFFFFFF);
        }
        // Hover-Info nur, wenn ein Werkzeug gewaehlt ist und es passt
        if (Commander.mode != null && hover.kind() != 0) {
            String what = hover.name();
            int w = tw(what) + 6;
            rect(ctx, mx + 8, my + 6, mx + 8 + w, my + 16, 0xA0000000);
            txt(ctx, what, mx + 11, my + 7, hover.kind() == 2 ? 0xFFFF7A6A : 0xFFE0E0E0);
        }
        // unten: kleine Werkzeug-Leiste
        int h = 14, gap = 3, pad = 8;
        int total = -gap;
        for (Object[] m : MODES) total += tw((String) m[1]) + pad * 2 + gap;
        total += tw("Stopp") + pad * 2 + gap;
        int x = width / 2 - total / 2, y = height - 34;
        rect(ctx, x - 4, y - 4, x + total + 4, y + h + 4, 0x90101014);
        String tip = null;
        for (Object[] m : MODES) {
            Mode mode = (Mode) m[0];
            int bw = tw((String) m[1]) + pad * 2;
            boolean hov = button(ctx, x, y, bw, h, (String) m[1], mx, my, Commander.mode == mode ? Theme.ACCENT : 0xFF2A2B31, () -> Commander.select(mode));
            if (hov) tip = (String) m[2];
            else if (Commander.mode == mode && tip == null) tip = (String) m[2];
            x += bw + gap;
        }
        int sw = tw("Stopp") + pad * 2;
        if (button(ctx, x, y, sw, h, "Stopp", mx, my, 0xFF6A2A2A, Commander::cancelTask)) tip = "Aufgabe abbrechen";
        String hint = tip != null ? tip : "WASD Kamera · Q/E drehen · Mausrad Zoom · G zurück";
        txt(ctx, hint, width / 2 - tw(hint) / 2, height - 14, 0xFF9A9A9A);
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
