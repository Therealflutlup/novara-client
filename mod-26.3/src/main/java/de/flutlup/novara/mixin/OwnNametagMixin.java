package de.flutlup.novara.mixin;

import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.BadgeModule;
import net.minecraft.client.Minecraft;
import net.minecraft.client.renderer.entity.player.AvatarRenderer;
import net.minecraft.world.entity.Avatar;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Eigenes Nametag in der 3. Person anzeigen. */
@Mixin(AvatarRenderer.class)
public abstract class OwnNametagMixin {
    @Inject(method = "shouldShowName(Lnet/minecraft/world/entity/Avatar;D)Z", at = @At("RETURN"), cancellable = true)
    private void novara$ownName(Avatar entity, double distance, CallbackInfoReturnable<Boolean> cir) {
        Minecraft mc = Minecraft.getInstance();
        if (cir.getReturnValueZ() || entity != mc.player || mc.gui.hud.isHidden()) return;
        if (mc.options.getCameraType().isFirstPerson()) return;
        if (!ModuleManager.on(BadgeModule.class) || !ModuleManager.get(BadgeModule.class).self.isOn()) return;
        cir.setReturnValue(true);
    }
}
