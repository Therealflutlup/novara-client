package de.flutlup.novara.gui;

import de.flutlup.novara.NovaraClient;
import net.dimaskama.mcef.api.MCEFApi;
import net.dimaskama.mcef.api.MCEFBrowser;
import net.minecraft.client.gui.Click;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.screen.Screen;
import net.minecraft.client.gl.RenderPipelines;
import net.minecraft.client.input.CharInput;
import net.minecraft.client.input.KeyInput;
import net.minecraft.text.Text;
import net.minecraft.util.Identifier;

// Schritt 1: Sneak+Rechtsklick auf Black Concrete oeffnet einen echten Browser als Vollbild-Screen.
// Noch ohne Welt-Rendering und ohne Sync – das kommt in Schritt 2.
public class WebDisplayScreen extends Screen {
    private static final Identifier TEX = Identifier.of("novara", "webdisplay");

    private final Screen parent;
    private final String url;
    private MCEFBrowser browser;
    private MCEFApi.Initialization init;

    public WebDisplayScreen(Screen parent, String url) {
        super(Text.literal("Web-Display"));
        this.parent = parent;
        this.url = url;
    }

    @Override
    protected void init() {
        if (init == null) init = MCEFApi.initialize();
        tryCreate();
    }

    private void tryCreate() {
        if (browser != null) {
            browser.resize(this.width, this.height);
            browser.setFocus(true);
            return;
        }
        if (init != null && init.isDone()) {
            try {
                MCEFApi api = MCEFApi.getInstance();
                browser = api.createBrowser(url, false);
                browser.resize(this.width, this.height);
                browser.setFocus(true);
                this.client.getTextureManager().registerTexture(TEX, new BrowserTexture(browser));
            } catch (Throwable t) {
                NovaraClient.LOGGER.error("Web-Display: Browser konnte nicht geoeffnet werden", t);
            }
        }
    }

    @Override
    public void render(DrawContext ctx, int mouseX, int mouseY, float delta) {
        super.render(ctx, mouseX, mouseY, delta);
        if (browser == null) {
            tryCreate();
            String msg;
            if (init != null && !init.isDone()) {
                float p = init.getPercentage();
                msg = "Browser-Engine wird geladen" + (p >= 0 ? " \u2026 " + (int) p + " %" : " \u2026");
            } else {
                msg = "Browser wird ge\u00f6ffnet \u2026";
            }
            ctx.drawCenteredTextWithShadow(this.textRenderer, Text.literal(msg), this.width / 2, this.height / 2, 0xFFFFFFFF);
            return;
        }
        if (browser.getTextureView() != null) {
            ctx.drawTexture(RenderPipelines.GUI_TEXTURED, TEX, 0, 0, 0f, 0f,
                    this.width, this.height, this.width, this.height, this.width, this.height);
        }
        ctx.drawTextWithShadow(this.textRenderer, Text.literal("ESC = schlie\u00dfen"), 6, this.height - 14, 0x80FFFFFF);
    }

    // --- Eingabe an den Browser weiterreichen ---
    @Override
    public boolean mouseClicked(Click click, boolean doubled) {
        if (browser != null) browser.onMouseClicked(click, doubled);
        return super.mouseClicked(click, doubled);
    }

    @Override
    public boolean mouseReleased(Click click) {
        if (browser != null) browser.onMouseReleased(click);
        return super.mouseReleased(click);
    }

    @Override
    public boolean mouseScrolled(double mx, double my, double h, double v) {
        if (browser != null) browser.onMouseScrolled((int) mx, (int) my, v);
        return super.mouseScrolled(mx, my, h, v);
    }

    @Override
    public void mouseMoved(double x, double y) {
        if (browser != null) browser.onMouseMoved((int) x, (int) y);
        super.mouseMoved(x, y);
    }

    @Override
    public boolean keyPressed(KeyInput input) {
        if (browser != null) browser.onKeyPressed(input);
        return super.keyPressed(input);
    }

    @Override
    public boolean keyReleased(KeyInput input) {
        if (browser != null) browser.onKeyReleased(input);
        return super.keyReleased(input);
    }

    @Override
    public boolean charTyped(CharInput input) {
        if (browser != null) browser.onCharTyped(input);
        return super.charTyped(input);
    }

    @Override
    public boolean shouldPause() {
        return false;
    }

    @Override
    public void removed() {
        if (browser != null) {
            try { this.client.getTextureManager().destroyTexture(TEX); } catch (Throwable ignored) {}
            try { browser.close(); } catch (Throwable ignored) {}
            browser = null;
        }
    }

    @Override
    public void close() {
        this.client.setScreen(parent);
    }
}
