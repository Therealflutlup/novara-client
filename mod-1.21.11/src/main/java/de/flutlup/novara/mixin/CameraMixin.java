package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.FreelookModule;
import net.minecraft.client.render.Camera;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.Shadow;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Camera.class)
public abstract class CameraMixin {
    @Shadow protected abstract void setRotation(float yaw, float pitch);

    @Inject(method = "update", at = @At(value = "INVOKE",
            target = "Lnet/minecraft/client/render/Camera;setRotation(FF)V", ordinal = 0, shift = At.Shift.AFTER))
    private void novara$freelook(CallbackInfo ci) {
        if (ModuleManager.all().isEmpty()) return;
        FreelookModule f = ModuleManager.get(FreelookModule.class);
        if (f.isActive()) setRotation(f.yaw, f.pitch);
    }
}
