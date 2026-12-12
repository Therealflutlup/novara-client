package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ColorSetting;
import de.flutlup.novara.util.CpsTracker;
import net.minecraft.client.KeyMapping;
import net.minecraft.client.gui.GuiGraphicsExtractor;

public class KeystrokesHud extends HudElement {
    public final BoolSetting mouse = add(new BoolSetting("Maustasten", true));
    public final BoolSetting space = add(new BoolSetting("Leertaste", true));
    public final ColorSetting pressedColor = add(new ColorSetting("Farbe gedrückt", 0.72f, 0.6f));

    public KeystrokesHud() { super("Keystrokes", "Zeigt gedrückte Tasten (WASD, Maus)", 0.005, 0.60, true); }

    @Override protected void draw(GuiGraphicsExtractor ctx, boolean editor) {
        int s = 22, g = 2;
        key(ctx, mc.options.keyUp, "W", s + g, 0, s, s);
        key(ctx, mc.options.keyLeft, "A", 0, s + g, s, s);
        key(ctx, mc.options.keyDown, "S", s + g, s + g, s, s);
        key(ctx, mc.options.keyRight, "D", 2 * (s + g), s + g, s, s);
        int y = 2 * (s + g);
        int full = 3 * s + 2 * g;
        if (mouse.isOn()) {
            int half = (full - g) / 2;
            key(ctx, mc.options.keyAttack, "LMB", 0, y, half, s, CpsTracker.left() + " CPS");
            key(ctx, mc.options.keyUse, "RMB", half + g, y, half, s, CpsTracker.right() + " CPS");
            y += s + g;
        }
        if (space.isOn()) {
            key(ctx, mc.options.keyJump, "———", 0, y, full, 12);
            y += 12 + g;
        }
        width = full;
        height = y - g;
    }

    private void key(GuiGraphicsExtractor ctx, KeyMapping kb, String label, int x, int y, int w, int h) { key(ctx, kb, label, x, y, w, h, null); }

    private void key(GuiGraphicsExtractor ctx, KeyMapping kb, String label, int x, int y, int w, int h, String sub) {
        boolean down = kb.isDown();
        int bg = down ? (pressedColor.color() & 0x00FFFFFF) | 0xC0000000 : 0x90000000;
        if (background.isOn() || down) ctx.fill(x, y, x + w, y + h, bg);
        int tc = down ? 0xFFFFFFFF : textColor.color();
        if (sub == null) {
            ctx.text(mc.font, label, x + (w - mc.font.width(label)) / 2, y + (h - 8) / 2, tc, true);
        } else {
            ctx.text(mc.font, label, x + (w - mc.font.width(label)) / 2, y + 2, tc, true);
            ctx.pose().pushMatrix();
            ctx.pose().translate(x + w / 2f, y + 12);
            ctx.pose().scale(0.6f, 0.6f);
            ctx.text(mc.font, sub, -mc.font.width(sub) / 2, 0, tc, true);
            ctx.pose().popMatrix();
        }
    }
}
