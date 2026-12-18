package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.CapePhysics;
import net.minecraft.client.renderer.entity.player.AvatarRenderer;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.world.entity.Avatar;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Weichere Cape-Animation. */
@Mixin(AvatarRenderer.class)
public abstract class CapeMixin {
    @Inject(method = "extractCapeState(Lnet/minecraft/world/entity/Avatar;Lnet/minecraft/client/renderer/entity/state/AvatarRenderState;F)V", at = @At("TAIL"))
    private void novara$capePhysics(Avatar entity, AvatarRenderState state, float partial, CallbackInfo ci) {
        float[] r = CapePhysics.apply(entity.getId(), state.capeFlap, state.capeLean, state.capeLean2);
        state.capeFlap = r[0];
        state.capeLean = r[1];
        state.capeLean2 = r[2];
    }
}
