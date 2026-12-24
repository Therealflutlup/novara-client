package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.ZoomModule;
import de.flutlup.novara.util.CpsTracker;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.Mouse;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(Mouse.class)
public abstract class MouseMixin {

    @Inject(method = "onMouseScroll", at = @At("HEAD"), cancellable = true)
    private void novara$zoomScroll(long window, double horizontal, double vertical, CallbackInfo ci) {
        if (ModuleManager.all().isEmpty() || vertical == 0) return;
        if (ModuleManager.get(de.flutlup.novara.module.impl.FreelookModule.class).onScroll(vertical)) { ci.cancel(); return; }
        ZoomModule zoom = ModuleManager.get(ZoomModule.class);
        if (zoom.isActive() && zoom.scroll.isOn()) {
            zoom.onScroll(vertical);
            ci.cancel();
        }
    }

    @Inject(method = "onMouseButton", at = @At("HEAD"))
    private void novara$cps(long window, net.minecraft.client.input.MouseInput input, int action, CallbackInfo ci) {
        if (action == 1 && MinecraftClient.getInstance().currentScreen == null) CpsTracker.click(input.button());
    }
}
