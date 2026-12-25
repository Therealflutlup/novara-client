package de.flutlup.novara.gui;

import com.mojang.blaze3d.textures.GpuTexture;
import com.mojang.blaze3d.textures.GpuTextureView;
import net.dimaskama.mcef.api.MCEFBrowser;
import net.minecraft.client.texture.AbstractTexture;

// Verpackt die GPU-Textur des Browsers als Minecraft-Textur, damit sie mit dem ganz normalen
// ctx.drawTexture(...) gezeichnet werden kann. Die Textur gehoert dem Browser – wir schliessen sie nicht.
public class BrowserTexture extends AbstractTexture {
    private final MCEFBrowser browser;

    public BrowserTexture(MCEFBrowser browser) {
        this.browser = browser;
    }

    @Override
    public GpuTexture getGlTexture() {
        return browser.getTexture();
    }

    @Override
    public GpuTextureView getGlTextureView() {
        return browser.getTextureView();
    }

    @Override
    public void close() {
        // Nichts tun – der Browser verwaltet seine Textur selbst.
    }
}
