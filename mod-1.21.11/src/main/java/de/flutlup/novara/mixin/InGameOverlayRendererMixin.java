package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.LowFireModule;
import net.minecraft.client.gui.hud.InGameOverlayRenderer;
import net.minecraft.client.render.VertexConsumerProvider;
import net.minecraft.client.util.math.MatrixStack;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(InGameOverlayRenderer.class)
public abstract class InGameOverlayRendererMixin {

    @Inject(method = "renderFireOverlay", at = @At("HEAD"))
    private static void novara$lowFireStart(MatrixStack matrices, VertexConsumerProvider vertexConsumers, net.minecraft.client.texture.Sprite sprite, CallbackInfo ci) {
        matrices.push();
        if (ModuleManager.on(LowFireModule.class)) {
            matrices.translate(0.0, -ModuleManager.get(LowFireModule.class).height.get(), 0.0);
        }
    }

    @Inject(method = "renderFireOverlay", at = @At("RETURN"))
    private static void novara$lowFireEnd(MatrixStack matrices, VertexConsumerProvider vertexConsumers, net.minecraft.client.texture.Sprite sprite, CallbackInfo ci) {
        matrices.pop();
    }
}
