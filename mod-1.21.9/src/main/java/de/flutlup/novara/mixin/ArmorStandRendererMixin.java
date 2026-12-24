package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.StandManager;
import net.minecraft.client.render.entity.ArmorStandEntityRenderer;
import net.minecraft.client.render.entity.state.ArmorStandEntityRenderState;
import net.minecraft.entity.decoration.ArmorStandEntity;
import net.minecraft.util.math.EulerAngle;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Eingerichtete Rüstungsständer: eigene Pose, Arme an, Bodenplatte aus. */
@Mixin(ArmorStandEntityRenderer.class)
public abstract class ArmorStandRendererMixin {
    @Inject(method = "updateRenderState(Lnet/minecraft/entity/decoration/ArmorStandEntity;Lnet/minecraft/client/render/entity/state/ArmorStandEntityRenderState;F)V", at = @At("TAIL"))
    private void novara$standPose(ArmorStandEntity stand, ArmorStandEntityRenderState state, float partial, CallbackInfo ci) {
        ((de.flutlup.novara.cosmetics.StandStateAccess) state).novara$setStandUuid(stand.getUuid());
        StandManager.Stand s = StandManager.get(stand.getUuid());
        if (s == null) return;
        state.headRotation = rot(s.pose[0]);
        state.bodyRotation = rot(s.pose[1]);
        state.leftArmRotation = rot(s.pose[2]);
        state.rightArmRotation = rot(s.pose[3]);
        state.leftLegRotation = rot(s.pose[4]);
        state.rightLegRotation = rot(s.pose[5]);
        state.showArms = true;
        state.showBasePlate = false;
    }

    private static EulerAngle rot(float[] a) { return new EulerAngle(a[0], a[1], a[2]); }
}
