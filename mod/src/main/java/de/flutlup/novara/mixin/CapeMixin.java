package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.CapePhysics;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import net.minecraft.client.render.entity.state.PlayerEntityRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Weichere Cape-Animation. */
@Mixin(PlayerEntityRenderer.class)
public abstract class CapeMixin {
    @Inject(method = "updateCape(Lnet/minecraft/client/network/AbstractClientPlayerEntity;Lnet/minecraft/client/render/entity/state/PlayerEntityRenderState;F)V", at = @At("TAIL"))
    private static void novara$capePhysics(AbstractClientPlayerEntity entity, PlayerEntityRenderState state, float partial, CallbackInfo ci) {
        float[] r = CapePhysics.apply(entity.getId(), state.field_53536, state.field_53537, state.field_53538);
        state.field_53536 = r[0];
        state.field_53537 = r[1];
        state.field_53538 = r[2];
    }
}
