package de.flutlup.novara.mixin;

import de.flutlup.novara.util.TpsTracker;
import net.minecraft.client.multiplayer.ClientPacketListener;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

@Mixin(ClientPacketListener.class)
public abstract class ClientPlayNetworkHandlerMixin {
    // TAIL: wird nur auf dem Haupt-Thread erreicht (nicht auf dem Netzwerk-Thread)
    @Inject(method = "handleSetTime", at = @At("TAIL"))
    private void novara$tps(CallbackInfo ci) {
        TpsTracker.onTimeUpdate();
    }
}
