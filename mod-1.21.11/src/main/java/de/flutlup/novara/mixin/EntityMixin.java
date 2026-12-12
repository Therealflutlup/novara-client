package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.PetManager;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.FreelookModule;
import net.minecraft.client.MinecraftClient;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Entity.class)
public abstract class EntityMixin {

    @Inject(method = "changeLookDirection", at = @At("HEAD"), cancellable = true)
    private void novara$freelook(double cursorDeltaX, double cursorDeltaY, CallbackInfo ci) {
        if (ModuleManager.all().isEmpty()) return;
        if ((Object) this != MinecraftClient.getInstance().player) return;
        FreelookModule f = ModuleManager.get(FreelookModule.class);
        if (f.isActive()) {
            f.look(cursorDeltaX, cursorDeltaY);
            ci.cancel();
        }
    }

    // Haustiere sind nur Deko: nicht anklickbar, nicht schiebbar
    @Inject(method = "canHit", at = @At("HEAD"), cancellable = true)
    private void novara$petNoHit(CallbackInfoReturnable<Boolean> cir) {
        if (PetManager.isPet(((Entity) (Object) this).getId())) cir.setReturnValue(false);
    }

    @Inject(method = "isPushable", at = @At("HEAD"), cancellable = true)
    private void novara$petNoPush(CallbackInfoReturnable<Boolean> cir) {
        if (PetManager.isPet(((Entity) (Object) this).getId())) cir.setReturnValue(false);
    }

    @Inject(method = "isCollidable", at = @At("HEAD"), cancellable = true)
    private void novara$petNoCollide(CallbackInfoReturnable<Boolean> cir) {
        if (PetManager.isPet(((Entity) (Object) this).getId())) cir.setReturnValue(false);
    }
}
