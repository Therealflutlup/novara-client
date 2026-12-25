package de.flutlup.novara.gui;

import net.dimaskama.mcef.api.MCEFBrowser;
import net.minecraft.client.gui.Click;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gl.RenderPipelines;
import net.minecraft.client.input.CharInput;
import net.minecraft.client.input.KeyInput;
import net.minecraft.text.Text;

// Vollbild-Steuerung eines Web-Bildschirms. Der Browser gehoert dem WebScreen (bleibt in der Welt bestehen),
// hier wird er nur bedient (URL eingeben, klicken, scrollen). ESC kehrt in die Welt zurueck.
public class WebDisplayScreen extends Screen {
    private final WebScreen screen;

    public WebDisplayScreen(WebScreen screen) {
        super(Text.literal("Web-Display"));
        this.screen = screen;
    }

    @Override
    protected void init() {
        if (screen.ready()) focusForControl();
    }

    private void focusForControl() {
        MCEFBrowser b = screen.browser();
        try {
            b.resize(this.width, this.height); // Steuerung in Fenstergroesse
            b.setFocus(true);
        } catch (Throwable ignored) {}
    }

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        super.render(ctx, mouseX, mouseY, delta);
        if (!screen.ready()) {
            if (screen.ensure()) focusForControl();
            float p = screen.loadingPercent();
            String msg = p >= 0
                    ? "Browser-Engine wird geladen \u2026 " + (int) p + " %"
                    : "Browser wird ge\u00f6ffnet \u2026";
            ctx.drawCenteredTextWithShadow(this.textRenderer, Text.literal(msg), this.width / 2, this.height / 2, 0xFFFFFFFF);
            return;
        }
        MCEFBrowser b = screen.browser();
        if (b.getTextureView() != null) {
            ctx.drawTexture(RenderPipelines.GUI_TEXTURED, screen.texId, 0, 0, 0f, 0f,
                    this.width, this.height, this.width, this.height, this.width, this.height);
        }
        ctx.drawTextWithShadow(this.textRenderer,
                Text.literal("ESC = schlie\u00dfen \u00b7 Block abbauen entfernt den Bildschirm"),
                6, this.height - 14, 0x80FFFFFF);
    }

    @Override
    public boolean mouseClicked(Click click, boolean doubled) {
        if (screen.ready()) screen.browser().onMouseClicked(click, doubled);
        return true;
    }

    @Override
    public boolean mouseReleased(Click click) {
        if (screen.ready()) screen.browser().onMouseReleased(click);
        return super.mouseReleased(click);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        if (screen.ready()) screen.browser().onMouseScrolled((int) mx, (int) my, v);
        return true;
    }

    @Override
    public void mouseMoved(double x, double y) {
        if (screen.ready()) screen.browser().onMouseMoved((int) x, (int) y);
        super.mouseMoved(x, y);
    }

    @Override
    public boolean keyPressed(KeyInput input) {
        if (screen.ready()) screen.browser().onKeyPressed(input);
        return super.keyPressed(input);
    }

    @Override
    public boolean keyReleased(KeyInput input) {
        if (screen.ready()) screen.browser().onKeyReleased(input);
        return super.keyReleased(input);
    }

    @Override
    public boolean charTyped(CharInput input) {
        if (screen.ready()) screen.browser().onCharTyped(input);
        return super.charTyped(input);
    }

    @Override
    public boolean shouldPause() {
        return false;
    }

    @Override
    public void removed() {
        if (screen.ready()) {
            try { screen.browser().setFocus(false); } catch (Throwable ignored) {}
            // zurueck auf Panel-Aufloesung, damit das In-Welt-Bild wieder korrekt skaliert
            try { screen.browser().resize(screen.panel.texWidth(), screen.panel.texHeight()); } catch (Throwable ignored) {}
        }
    }
}
