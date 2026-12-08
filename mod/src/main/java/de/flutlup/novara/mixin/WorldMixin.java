package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.TimeChangerModule;
import de.flutlup.novara.module.impl.WeatherModule;
import net.minecraft.client.world.ClientWorld;
import net.minecraft.world.World;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(World.class)
public abstract class WorldMixin {

    @Inject(method = "getTimeOfDay", at = @At("HEAD"), cancellable = true)
    private void novara$time(CallbackInfoReturnable<Long> cir) {
        if ((Object) this instanceof ClientWorld && ModuleManager.on(TimeChangerModule.class)) {
            cir.setReturnValue((long) ModuleManager.get(TimeChangerModule.class).time.getInt());
        }
    }

    @Inject(method = "getRainGradient", at = @At("HEAD"), cancellable = true)
    private void novara$rain(float delta, CallbackInfoReturnable<Float> cir) {
        if ((Object) this instanceof ClientWorld && ModuleManager.on(WeatherModule.class)) {
            cir.setReturnValue(ModuleManager.get(WeatherModule.class).rain());
        }
    }

    @Inject(method = "getThunderGradient", at = @At("HEAD"), cancellable = true)
    private void novara$thunder(float delta, CallbackInfoReturnable<Float> cir) {
        if ((Object) this instanceof ClientWorld && ModuleManager.on(WeatherModule.class)) {
            cir.setReturnValue(ModuleManager.get(WeatherModule.class).thunder());
        }
    }
}
