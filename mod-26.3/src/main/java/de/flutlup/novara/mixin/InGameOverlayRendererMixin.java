package de.flutlup.novara.mixin;

import com.mojang.blaze3d.vertex.PoseStack;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.LowFireModule;
import net.minecraft.client.renderer.MultiBufferSource;
import net.minecraft.client.renderer.ScreenEffectRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ScreenEffectRenderer.class)
public abstract class InGameOverlayRendererMixin {

    @Inject(method = "renderFire", at = @At("HEAD"))
    private static void novara$lowFireStart(PoseStack matrices, MultiBufferSource vertexConsumers, net.minecraft.client.renderer.texture.TextureAtlasSprite sprite, CallbackInfo ci) {
        matrices.pushPose();
        if (ModuleManager.on(LowFireModule.class)) {
            matrices.translate(0.0, -ModuleManager.get(LowFireModule.class).height.get(), 0.0);
        }
    }

    @Inject(method = "renderFire", at = @At("RETURN"))
    private static void novara$lowFireEnd(PoseStack matrices, MultiBufferSource vertexConsumers, net.minecraft.client.renderer.texture.TextureAtlasSprite sprite, CallbackInfo ci) {
        matrices.popPose();
    }
}
