package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.StandManager;
import net.minecraft.client.renderer.entity.ArmorStandRenderer;
import net.minecraft.client.renderer.entity.state.ArmorStandRenderState;
import net.minecraft.core.Rotations;
import net.minecraft.world.entity.decoration.ArmorStand;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Eingerichtete Rüstungsständer: eigene Pose, Arme an, Bodenplatte aus. */
@Mixin(ArmorStandRenderer.class)
public abstract class ArmorStandRendererMixin {
    @Inject(method = "extractRenderState(Lnet/minecraft/world/entity/decoration/ArmorStand;Lnet/minecraft/client/renderer/entity/state/ArmorStandRenderState;F)V", at = @At("TAIL"))
    private void novara$standPose(ArmorStand stand, ArmorStandRenderState state, float partial, CallbackInfo ci) {
        ((de.flutlup.novara.cosmetics.StandStateAccess) state).novara$setStandUuid(stand.getUUID());
        StandManager.Stand s = StandManager.get(stand.getUUID());
        if (s == null) return;
        state.headPose = rot(s.pose[0]);
        state.bodyPose = rot(s.pose[1]);
        state.leftArmPose = rot(s.pose[2]);
        state.rightArmPose = rot(s.pose[3]);
        state.leftLegPose = rot(s.pose[4]);
        state.rightLegPose = rot(s.pose[5]);
        state.showArms = true;
        state.showBasePlate = false;
    }

    private static Rotations rot(float[] a) { return new Rotations(a[0], a[1], a[2]); }
}
