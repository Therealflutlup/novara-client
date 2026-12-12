package de.flutlup.novara.gui;

import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.text.Text;

import java.util.ArrayList;
import java.util.List;

/** Gemeinsame Basis fuer die neuen Granit-Fenster (Panel, Buttons, Klick-Bereiche). */
public abstract class GranitScreen extends Screen {
    protected record Region(int x, int y, int w, int h, Runnable run) {}
    protected final List<Region> regions = new ArrayList<>();
    protected final Screen parent;
    protected int px, py, pw, ph;
    protected String message;
    protected long messageAt;
    protected boolean messageError;
    private final long openedAt = System.currentTimeMillis();

    protected GranitScreen(String title, Screen parent) {
        super(Text.literal(title));
        this.parent = parent;
    }

    /** Panel-Groesse festlegen (wird in init aufgerufen). */
    protected void layout(int w, int h) {
        pw = Math.min(w, width - 16);
        ph = Math.min(h, height - 16);
        px = (width - pw) / 2;
        py = (height - ph) / 2;
    }

    @Override
    public void renderBackground(DrawContext ctx, int mouseX, int mouseY, float delta) {
        super.renderBackground(ctx, mouseX, mouseY, delta);
        regions.clear();
        float e = Theme.openEase(openedAt);
        int a = (int) (e * 255);
        ctx.fill(px - 1, py - 1, px + pw + 1, py + ph + 1, ((int) (a * 0.4f) << 24));
        ctx.fill(px, py, px + pw, py + ph, Theme.BG);
        Theme.gradientH(ctx, px, py, pw, 2, Theme.ACCENT, Theme.ACCENT_2);
        ctx.drawText(textRenderer, title, px + 12, py + 12, Theme.TEXT, true);
        drawPanel(ctx, mouseX, mouseY);
        if (message != null && System.currentTimeMillis() - messageAt < 4000) {
            int mw = textRenderer.getWidth(message) + 16;
            int mx = px + (pw - mw) / 2, my = py + ph - 24;
            ctx.fill(mx, my, mx + mw, my + 16, 0xF01C1D21);
            ctx.fill(mx, my, mx + 2, my + 16, messageError ? 0xFFE5484D : Theme.ACCENT);
            ctx.drawText(textRenderer, message, mx + 9, my + 4, Theme.TEXT, false);
        }
    }

    protected abstract void drawPanel(DrawContext ctx, int mouseX, int mouseY);

    protected void say(String text, boolean error) {
        message = text;
        messageError = error;
        messageAt = System.currentTimeMillis();
    }

    protected boolean button(DrawContext ctx, int x, int y, int w, int h, String label, int mouseX, int mouseY, int color, Runnable run) {
        boolean hover = Theme.inside(mouseX, mouseY, x, y, w, h);
        int bg = color != 0 ? color : Theme.CARD;
        Theme.roundRect(ctx, x, y, w, h, hover ? Theme.lerp(bg, 0xFFFFFFFF, 0.12f) : bg);
        ctx.drawText(textRenderer, label, x + (w - textRenderer.getWidth(label)) / 2, y + (h - 8) / 2, Theme.TEXT, false);
        if (run != null) regions.add(new Region(x, y, w, h, run));
        return hover;
    }

    @Override
    public boolean mouseClicked(net.minecraft.client.gui.Click click, boolean doubled) {
        double mx = click.x(), my = click.y(); int button = click.button();
        if (super.mouseClicked(click, doubled)) return true;
        for (int i = regions.size() - 1; i >= 0; i--) {
            Region r = regions.get(i);
            if (Theme.inside(mx, my, r.x(), r.y(), r.w(), r.h())) { r.run().run(); return true; }
        }
        return false;
    }

    @Override
    public void close() { client.setScreen(parent); }

    @Override
    public boolean shouldPause() { return false; }
}
