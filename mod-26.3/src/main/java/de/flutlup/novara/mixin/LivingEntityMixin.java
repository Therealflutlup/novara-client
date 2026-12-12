package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.PetManager;
import net.minecraft.world.entity.Entity;
import net.minecraft.world.entity.LivingEntity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** LivingEntity ueberschreibt canHit/isPushable – deshalb auch hier fuer Haustiere abschalten. */
@Mixin(LivingEntity.class)
public abstract class LivingEntityMixin {

    @Inject(method = "isPickable", at = @At("HEAD"), cancellable = true)
    private void novara$petNoHit(CallbackInfoReturnable<Boolean> cir) {
        if (PetManager.isPet(((Entity) (Object) this).getId())) cir.setReturnValue(false);
    }

    @Inject(method = "isPushable", at = @At("HEAD"), cancellable = true)
    private void novara$petNoPush(CallbackInfoReturnable<Boolean> cir) {
        if (PetManager.isPet(((Entity) (Object) this).getId())) cir.setReturnValue(false);
    }
}
