package de.flutlup.novara.mixin;

import de.flutlup.novara.module.impl.PlayerHighlightModule;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Entity.class)
public abstract class HighlightColorMixin {
    @Inject(method = "getTeamColor()I", at = @At("HEAD"), cancellable = true)
    private void novara$highlightColor(CallbackInfoReturnable<Integer> cir) {
        int c = PlayerHighlightModule.colorFor((Entity) (Object) this);
        if (c != 0) cir.setReturnValue(c);
    }
}
