package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.FreelookModule;
import net.minecraft.client.Camera;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Camera.class)
public abstract class CameraMixin {
    @Shadow protected abstract void setRotation(float yaw, float pitch);
    @Shadow protected abstract void setPosition(double x, double y, double z);
    @Shadow private boolean detached;

    /** Granit+ Kommando-Ansicht: Kamera schwebt schraeg ueber dem Spieler. */
    @Inject(method = "update", at = @At("TAIL"))
    private void novara$plus(CallbackInfo ci) {
        if (!de.flutlup.novara.plus.Commander.active()) return;
        de.flutlup.novara.plus.Commander.updateCamera(1f);
        detached = true;
        setRotation(de.flutlup.novara.plus.Commander.camYaw, de.flutlup.novara.plus.Commander.camPitch);
        setPosition(de.flutlup.novara.plus.Commander.camX, de.flutlup.novara.plus.Commander.camY, de.flutlup.novara.plus.Commander.camZ);
    }

    @Inject(method = "update", at = @At(value = "INVOKE",
            target = "Lnet/minecraft/client/Camera;alignWithEntity(F)V", shift = At.Shift.AFTER))
    private void novara$freelook(CallbackInfo ci) {
        if (ModuleManager.all().isEmpty()) return;
        FreelookModule f = ModuleManager.get(FreelookModule.class);
        if (f.isActive()) setRotation(f.yaw, f.pitch);
    }

    @org.spongepowered.asm.mixin.injection.Inject(method = "calculateFov", at = @At("RETURN"), cancellable = true)
    private void novara$zoom(float partialTick, org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable<Float> cir) {
        if (ModuleManager.all().isEmpty()) return;
        double div = ModuleManager.get(de.flutlup.novara.module.impl.ZoomModule.class).getDivisor();
        if (div != 1.0) cir.setReturnValue((float) (cir.getReturnValue() / div));
    }
}
