package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.TimeChangerModule;
import de.flutlup.novara.module.impl.WeatherModule;
import net.minecraft.client.multiplayer.ClientLevel;
import net.minecraft.world.level.Level;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Level.class)
public abstract class WorldMixin {

    @Inject(method = {"getOverworldClockTime", "getDefaultClockTime"}, at = @At("HEAD"), cancellable = true)
    private void novara$time(CallbackInfoReturnable<Long> cir) {
        if ((Object) this instanceof ClientLevel && ModuleManager.on(TimeChangerModule.class)) {
            cir.setReturnValue((long) ModuleManager.get(TimeChangerModule.class).time.getInt());
        }
    }

    @Inject(method = "getRainLevel", at = @At("HEAD"), cancellable = true)
    private void novara$rain(float delta, CallbackInfoReturnable<Float> cir) {
        if ((Object) this instanceof ClientLevel && ModuleManager.on(WeatherModule.class)) {
            cir.setReturnValue(ModuleManager.get(WeatherModule.class).rain());
        }
    }

    @Inject(method = "getThunderLevel", at = @At("HEAD"), cancellable = true)
    private void novara$thunder(float delta, CallbackInfoReturnable<Float> cir) {
        if ((Object) this instanceof ClientLevel && ModuleManager.on(WeatherModule.class)) {
            cir.setReturnValue(ModuleManager.get(WeatherModule.class).thunder());
        }
    }
}
