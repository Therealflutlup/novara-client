package de.flutlup.novara.gui;

import java.util.ArrayList;
import java.util.List;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.screens.Screen;
import net.minecraft.network.chat.Component;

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
        super(Component.literal(title));
        this.parent = parent;
    }

    /** Panel-Groesse festlegen (wird in init aufgerufen). */
    protected void layout(int w, int h) {
        // etwas kompakter als frueher (ca. 90 %)
        pw = Math.min(Math.round(w * 0.9f), width - 16);
        ph = Math.min(Math.round(h * 0.9f), height - 16);
        px = (width - pw) / 2;
        py = (height - ph) / 2;
    }

    @Override
    public void extractBackground(GuiGraphicsExtractor ctx, int mouseX, int mouseY, float delta) {
        if (frameless()) { regions.clear(); Anim.frame(); drawPanel(ctx, mouseX, mouseY); return; }
        super.extractBackground(ctx, mouseX, mouseY, delta);
        regions.clear();
        Anim.frame();
        float e = Theme.openEase(openedAt);
        int a = (int) (e * 255);
        var pose = ctx.pose();
        pose.pushMatrix();
        pose.translate(width / 2f, height / 2f + (1 - e) * 10f);
        pose.scale(0.95f + 0.05f * e, 0.95f + 0.05f * e);
        pose.translate(-width / 2f, -height / 2f);
        ctx.fill(px - 1, py - 1, px + pw + 1, py + ph + 1, ((int) (a * 0.4f) << 24));
        ctx.fill(px, py, px + pw, py + ph, Theme.BG);
        Theme.gradientH(ctx, px, py, pw, 2, Theme.ACCENT, Theme.ACCENT_2);
        ctx.text(font, title, px + 12, py + 12, Theme.TEXT, true);
        drawPanel(ctx, mouseX, mouseY);
        if (message != null && System.currentTimeMillis() - messageAt < 4000) {
            int mw = font.width(message) + 16;
            int mx = px + (pw - mw) / 2, my = py + ph - 24;
            ctx.fill(mx, my, mx + mw, my + 16, 0xF01C1D21);
            ctx.fill(mx, my, mx + 2, my + 16, messageError ? 0xFFE5484D : Theme.ACCENT);
            ctx.text(font, message, mx + 9, my + 4, Theme.TEXT, false);
        }
        pose.popMatrix();
    }

    /** Ohne Fenster-Rahmen und ohne Abdunkeln (z. B. Handy-Menü). */
    protected boolean frameless() { return false; }

    protected abstract void drawPanel(GuiGraphicsExtractor ctx, int mouseX, int mouseY);

    // ------------------------------------------------------------------
    // Hilfen, damit die Granit-Fenster in allen Minecraft-Versionen gleich aussehen.
    // (Nur diese Methoden unterscheiden sich zwischen 1.21.4, 1.21.11 und 26.3.)
    // ------------------------------------------------------------------

    /** Eingabefeld, das in allen Versionen gleich bedient wird. */
    public interface Field {
        String get();
        void set(String v);
        void move(int x, int y, int w);
    }

    protected Field field(int x, int y, int w, String hint, int max) {
        net.minecraft.client.gui.components.EditBox f = new net.minecraft.client.gui.components.EditBox(font, x, y, w, 16, Component.literal(hint));
        f.setHint(Component.literal(hint));
        f.setMaxLength(max);
        addRenderableWidget(f);
        return new Field() {
            public String get() { return f.getValue(); }
            public void set(String v) { f.setValue(v); }
            public void move(int nx, int ny, int nw) { f.setX(nx); f.setY(ny); f.setWidth(nw); }
        };
    }

    protected void txt(GuiGraphicsExtractor ctx, String s, int x, int y, int color) { ctx.text(font, s, x, y, color, false); }
    protected void txtS(GuiGraphicsExtractor ctx, String s, int x, int y, int color) { ctx.text(font, s, x, y, color, true); }
    protected int tw(String s) { return font.width(s); }

    /** Text kuerzen, damit er in die Breite passt. */
    protected String fit(String s, int maxW) {
        if (s == null) return "";
        if (tw(s) <= maxW) return s;
        while (s.length() > 1 && tw(s + "…") > maxW) s = s.substring(0, s.length() - 1);
        return s + "…";
    }

    /** Kleine Karte mit Rand, wie im restlichen Menue. */
    protected void card(GuiGraphicsExtractor ctx, int x, int y, int w, int h, boolean hover, int border) {
        Theme.roundRect(ctx, x, y, w, h, hover ? Theme.CARD_HOVER : Theme.CARD);
        if (border != 0) {
            rect(ctx, x + 1, y, x + w - 1, y + 1, border);
            rect(ctx, x + 1, y + h - 1, x + w - 1, y + h, border);
            rect(ctx, x, y + 1, x + 1, y + h - 1, border);
            rect(ctx, x + w - 1, y + 1, x + w, y + h - 1, border);
        }
    }

    /** Fortschrittsbalken 0..1. */
    protected void bar(GuiGraphicsExtractor ctx, int x, int y, int w, int h, float p) {
        Theme.roundRect(ctx, x, y, w, h, Theme.OFF);
        int fw = Math.max(0, Math.min(w, (int) (w * p)));
        if (fw > 2) Theme.gradientH(ctx, x + 1, y, fw - 1, h, Theme.ACCENT, Theme.ACCENT_2);
    }
    protected void rect(GuiGraphicsExtractor ctx, int x1, int y1, int x2, int y2, int color) { ctx.fill(x1, y1, x2, y2, color); }
    protected void clip(GuiGraphicsExtractor ctx, int x1, int y1, int x2, int y2) { ctx.enableScissor(x1, y1, x2, y2); }
    protected void unclip(GuiGraphicsExtractor ctx) { ctx.disableScissor(); }

    /** Bild aus den Mod-Ressourcen (Emotes 128x128, sonst 64x64), z. B. "textures/emotes/wave.png". */
    protected void image(GuiGraphicsExtractor ctx, String path, int x, int y, int size) {
        int t = path.startsWith("textures/emotes/") ? 128 : 64;
        ctx.blit(net.minecraft.client.renderer.RenderPipelines.GUI_TEXTURED, net.minecraft.resources.Identifier.fromNamespaceAndPath("novara", path), x, y, 0f, 0f, size, size, t, t, t, t);
    }

    /** Vorderseite eines Capes (wird bei Bedarf geladen). */
    /** Foto/Clip-Bild gestreckt in das Rechteck zeichnen. */
    protected void mediaTex(GuiGraphicsExtractor ctx, MediaTex.Tex t, int x, int y, int w, int h) {
        ctx.blit(net.minecraft.client.renderer.RenderPipelines.GUI_TEXTURED, t.id(), x, y, 0f, 0f, w, h, t.w(), t.h(), t.w(), t.h());
    }

    protected void capeImage(GuiGraphicsExtractor ctx, String capeId, int x, int y, int w, int h) {
        net.minecraft.resources.Identifier tex = de.flutlup.novara.cosmetics.CosmeticsManager.getCapeTexture(capeId);
        if (tex == null) { rect(ctx, x, y, x + w, y + h, 0xFF2A2B30); return; }
        ctx.blit(net.minecraft.client.renderer.RenderPipelines.GUI_TEXTURED, tex, x, y, 1f, 1f, w, h, 10, 16, 64, 32);
    }

    /** Anderes Granit-Fenster oeffnen. */
    protected void open(net.minecraft.client.gui.screens.Screen next) { minecraft.gui.setScreen(next); }
    protected void openParent() { minecraft.gui.setScreen(parent); }
    protected String playerName() { return minecraft.getUser().getName(); }

    /** Kopfzeile mit Zurueck-Knopf und Coins rechts oben. */
    protected void header(GuiGraphicsExtractor ctx, int mouseX, int mouseY) {
        String coins = "● " + de.flutlup.novara.social.Granit.coinsText();
        int cw = tw(coins) + 14;
        Theme.roundRect(ctx, px + pw - cw - 10, py + 8, cw, 15, 0xFF2A2116);
        txt(ctx, coins, px + pw - cw - 3, py + 12, Theme.ACCENT_2);
        if (de.flutlup.novara.social.Granit.vip) {
            String v = "VIP";
            Theme.roundRect(ctx, px + pw - cw - 18 - tw(v), py + 8, tw(v) + 8, 15, 0xFF5A4410);
            txt(ctx, v, px + pw - cw - 14 - tw(v), py + 12, 0xFFFFD45A);
        }
        if (parent != null) button(ctx, px + pw - cw - (de.flutlup.novara.social.Granit.vip ? 64 : 34) - 20, py + 8, 20, 15, "←", mouseX, mouseY, 0, this::openParent);
    }

    /** Scrollen: Unterklassen lesen "scrollY" und setzen "scrollMax". */
    protected double scrollY;
    protected int scrollMax;

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        scrollY = Math.max(0, Math.min(scrollMax, scrollY - v * 18));
        return true;
    }

    /** Enter-Taste in einem Fenster (z. B. Eingabe absenden). */
    protected boolean onEnter() { return false; }

    @Override
    public boolean keyPressed(net.minecraft.client.input.KeyEvent input) {
        int k = input.key();
        if ((k == com.mojang.blaze3d.platform.InputConstants.KEY_RETURN || k == com.mojang.blaze3d.platform.InputConstants.KEY_NUMPADENTER) && onEnter()) return true;
        return super.keyPressed(input);
    }

    /** Wird pro Bild aufgerufen, z. B. um Daten nachzuladen. */
    @Override
    public void tick() { super.tick(); }

    protected void say(String text, boolean error) {
        message = text;
        messageError = error;
        messageAt = System.currentTimeMillis();
    }

    protected boolean button(GuiGraphicsExtractor ctx, int x, int y, int w, int h, String label, int mouseX, int mouseY, int color, Runnable run) {
        boolean hover = Theme.inside(mouseX, mouseY, x, y, w, h);
        int bg = color != 0 ? color : Theme.CARD;
        float hv = Anim.to("gb." + getClass().getSimpleName() + label + x + "," + y, hover, 16f);
        Theme.roundRect(ctx, x, y, w, h, Theme.lerp(bg, 0xFFFFFFFF, 0.12f * hv));
        ctx.text(font, label, x + (w - font.width(label)) / 2, y + (h - 8) / 2, Theme.TEXT, false);
        if (run != null) regions.add(new Region(x, y, w, h, run));
        return hover;
    }

    @Override
    public boolean mouseClicked(net.minecraft.client.input.MouseButtonEvent click, boolean doubled) {
        if (overlayClick()) return true;
        double mx = click.x(), my = click.y(); int button = click.button();
        if (super.mouseClicked(click, doubled)) return true;
        for (int i = regions.size() - 1; i >= 0; i--) {
            Region r = regions.get(i);
            if (Theme.inside(mx, my, r.x(), r.y(), r.w(), r.h())) { r.run().run(); return true; }
        }
        return onFreeClick(mx, my, button);
    }

    /** Klick waehrend einer Overlay-Ansicht abfangen (true = verbraucht). */
    protected boolean overlayClick() { return false; }

    /** Ebene ueber allem (auch ueber Eingabefeldern), z. B. grosse Bildansicht. */
    protected void drawOverlay(GuiGraphicsExtractor ctx, int mouseX, int mouseY) {}

    @Override
    public void extractRenderState(GuiGraphicsExtractor ctx, int mouseX, int mouseY, float delta) {
        super.extractRenderState(ctx, mouseX, mouseY, delta);
        drawOverlay(ctx, mouseX, mouseY);
    }

    /** Klick ausserhalb aller Knoepfe (z. B. Granit+ Kommando-Ansicht). */
    protected boolean onFreeClick(double mx, double my, int button) { return false; }

    @Override
    public void onClose() { minecraft.gui.setScreen(parent); }

    @Override
    public boolean isPauseScreen() { return false; }
}
