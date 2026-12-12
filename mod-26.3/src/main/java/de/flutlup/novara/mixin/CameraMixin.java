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
