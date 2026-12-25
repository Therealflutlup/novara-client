package de.flutlup.novara.mixin;

import de.flutlup.novara.gui.WebScreenManager;
import net.minecraft.client.render.WorldRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

// Zeichnet die Web-Bildschirme am Ende des Welt-Renderings direkt in die Welt.
// Unabhaengig von der Fabric-API (nur Yarn-Mappings).
@Mixin(WorldRenderer.class)
public abstract class WorldRendererMixin {

    @Inject(method = "render", at = @At("TAIL"), require = 0)
    private void novara$webScreens(CallbackInfo ci) {
        try {
            WebScreenManager.get().renderWorld();
        } catch (Throwable ignored) {
            // Rendering darf das Spiel niemals crashen
        }
    }
}
