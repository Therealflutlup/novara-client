package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.BadgeModule;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.entity.PlayerEntityRenderer;
import net.minecraft.entity.PlayerLikeEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Eigenes Nametag in der 3. Person anzeigen. */
@Mixin(PlayerEntityRenderer.class)
public abstract class OwnNametagMixin {
    @Inject(method = "hasLabel(Lnet/minecraft/entity/PlayerLikeEntity;D)Z", at = @At("RETURN"), cancellable = true)
    private void novara$ownName(PlayerLikeEntity entity, double distance, CallbackInfoReturnable<Boolean> cir) {
        MinecraftClient mc = MinecraftClient.getInstance();
        if (cir.getReturnValueZ() || entity != mc.player || mc.options.hudHidden) return;
        if (mc.options.getPerspective().isFirstPerson()) return;
        if (!ModuleManager.on(BadgeModule.class) || !ModuleManager.get(BadgeModule.class).self.isOn()) return;
        cir.setReturnValue(true);
    }
}
