package de.flutlup.novara.hud.impl;

import de.flutlup.novara.hud.HudElement;
import de.flutlup.novara.module.setting.BoolSetting;
import de.flutlup.novara.module.setting.ColorSetting;
import de.flutlup.novara.util.CpsTracker;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.option.KeyBinding;

public class KeystrokesHud extends HudElement {
    public final BoolSetting mouse = add(new BoolSetting("Maustasten", true));
    public final BoolSetting space = add(new BoolSetting("Leertaste", true));
    public final ColorSetting pressedColor = add(new ColorSetting("Farbe gedrückt", 0.72f, 0.6f));

    public KeystrokesHud() { super("Keystrokes", "Zeigt gedrückte Tasten (WASD, Maus)", 0.005, 0.60, true); }

    @Override protected void draw(DrawContext ctx, boolean editor) {
        int s = 22, g = 2;
        key(ctx, mc.options.forwardKey, "W", s + g, 0, s, s);
        key(ctx, mc.options.leftKey, "A", 0, s + g, s, s);
        key(ctx, mc.options.backKey, "S", s + g, s + g, s, s);
        key(ctx, mc.options.rightKey, "D", 2 * (s + g), s + g, s, s);
        int y = 2 * (s + g);
        int full = 3 * s + 2 * g;
        if (mouse.isOn()) {
            int half = (full - g) / 2;
            key(ctx, mc.options.attackKey, "LMB", 0, y, half, s, CpsTracker.left() + " CPS");
            key(ctx, mc.options.useKey, "RMB", half + g, y, half, s, CpsTracker.right() + " CPS");
            y += s + g;
        }
        if (space.isOn()) {
            key(ctx, mc.options.jumpKey, "———", 0, y, full, 12);
            y += 12 + g;
        }
        width = full;
        height = y - g;
    }

    private void key(DrawContext ctx, KeyBinding kb, String label, int x, int y, int w, int h) { key(ctx, kb, label, x, y, w, h, null); }

    private void key(DrawContext ctx, KeyBinding kb, String label, int x, int y, int w, int h, String sub) {
        boolean down = kb.isPressed();
        int bg = down ? (pressedColor.color() & 0x00FFFFFF) | 0xC0000000 : 0x90000000;
        if (background.isOn() || down) ctx.fill(x, y, x + w, y + h, bg);
        int tc = down ? 0xFFFFFFFF : textColor.color();
        if (sub == null) {
            ctx.drawText(mc.textRenderer, label, x + (w - mc.textRenderer.getWidth(label)) / 2, y + (h - 8) / 2, tc, true);
        } else {
            ctx.drawText(mc.textRenderer, label, x + (w - mc.textRenderer.getWidth(label)) / 2, y + 2, tc, true);
            ctx.getMatrices().pushMatrix();
            ctx.getMatrices().translate(x + w / 2f, y + 12);
            ctx.getMatrices().scale(0.6f, 0.6f);
            ctx.drawText(mc.textRenderer, sub, -mc.textRenderer.getWidth(sub) / 2, 0, tc, true);
            ctx.getMatrices().popMatrix();
        }
    }
}
