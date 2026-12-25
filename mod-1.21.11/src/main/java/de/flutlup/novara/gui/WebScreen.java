package de.flutlup.novara.gui;

import de.flutlup.novara.NovaraClient;
import net.dimaskama.mcef.api.MCEFApi;
import net.dimaskama.mcef.api.MCEFBrowser;
import net.minecraft.client.MinecraftClient;
import net.minecraft.util.Identifier;

// Ein einzelner Web-Bildschirm in der Welt: eigener Browser + eigene Textur, auf einem Panel.
public class WebScreen {
    private static int counter;

    public final WebPanel panel;
    public final Identifier texId;
    public String url;

    private MCEFBrowser browser;
    private MCEFApi.Initialization init;
    private boolean textureRegistered;

    public WebScreen(WebPanel panel, String url) {
        this.panel = panel;
        this.url = url;
        this.texId = Identifier.of("novara", "webscreen_" + (counter++));
    }

    public MCEFBrowser browser() { return browser; }

    public boolean ready() { return browser != null; }

    // Fortschritt des einmaligen Chromium-Downloads (0..100) oder -1.
    public float loadingPercent() {
        return init != null && !init.isDone() ? init.getPercentage() : -1f;
    }

    // Browser bei Bedarf anlegen; gibt true zurueck, sobald er bereit ist.
    public boolean ensure() {
        if (browser != null) return true;
        try {
            if (init == null) init = MCEFApi.initialize();
            if (init != null && init.isDone()) {
                MCEFApi api = MCEFApi.getInstance();
                browser = api.createBrowser(url, false);
                browser.resize(panel.texWidth(), panel.texHeight());
                MinecraftClient.getInstance().getTextureManager().registerTexture(texId, new BrowserTexture(browser));
                textureRegistered = true;
                return true;
            }
        } catch (Throwable t) {
            NovaraClient.LOGGER.error("Web-Bildschirm: Browser konnte nicht geoeffnet werden", t);
        }
        return false;
    }

    public void close() {
        try {
            if (textureRegistered) MinecraftClient.getInstance().getTextureManager().destroyTexture(texId);
        } catch (Throwable ignored) {}
        try {
            if (browser != null) browser.close();
        } catch (Throwable ignored) {}
        browser = null;
        textureRegistered = false;
    }
}
