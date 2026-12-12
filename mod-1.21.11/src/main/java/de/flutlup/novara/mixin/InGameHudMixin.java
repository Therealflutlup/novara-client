package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.CrosshairModule;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.hud.InGameHud;
import net.minecraft.client.render.RenderTickCounter;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(InGameHud.class)
public abstract class InGameHudMixin {

    @Inject(method = "renderCrosshair", at = @At("HEAD"), cancellable = true)
    private void novara$crosshair(DrawContext context, RenderTickCounter tickCounter, CallbackInfo ci) {
        if (!ModuleManager.on(CrosshairModule.class)) return;
        ci.cancel();
        MinecraftClient mc = MinecraftClient.getInstance();
        if (!mc.options.getPerspective().isFirstPerson() || mc.getDebugHud().shouldShowDebugHud()) return;
        ModuleManager.get(CrosshairModule.class).render(context);
    }
}
