package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.NoHurtCamModule;
import de.flutlup.novara.module.impl.ZoomModule;
import net.minecraft.client.render.GameRenderer;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(GameRenderer.class)
public abstract class GameRendererMixin {

    @Inject(method = "getFov", at = @At("RETURN"), cancellable = true)
    private void novara$zoom(CallbackInfoReturnable<Float> cir) {
        if (ModuleManager.all().isEmpty()) return;
        double div = ModuleManager.get(ZoomModule.class).getDivisor();
        if (div != 1.0) cir.setReturnValue((float) (cir.getReturnValue() / div));
    }

    @Inject(method = "tiltViewWhenHurt", at = @At("HEAD"), cancellable = true)
    private void novara$noHurtCam(CallbackInfo ci) {
        if (ModuleManager.on(NoHurtCamModule.class)) ci.cancel();
    }
}
