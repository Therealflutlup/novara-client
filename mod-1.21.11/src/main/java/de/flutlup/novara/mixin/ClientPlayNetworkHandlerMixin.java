package de.flutlup.novara.mixin;

import de.flutlup.novara.util.TpsTracker;
import net.minecraft.client.network.ClientPlayNetworkHandler;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ClientPlayNetworkHandler.class)
public abstract class ClientPlayNetworkHandlerMixin {
    // TAIL: wird nur auf dem Haupt-Thread erreicht (nicht auf dem Netzwerk-Thread)
    @Inject(method = "onWorldTimeUpdate", at = @At("TAIL"))
    private void novara$tps(CallbackInfo ci) {
        TpsTracker.onTimeUpdate();
    }
}
