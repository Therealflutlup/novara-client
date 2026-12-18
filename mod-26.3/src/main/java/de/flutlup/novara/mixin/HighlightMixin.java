package de.flutlup.novara.mixin;

import de.flutlup.novara.module.impl.PlayerHighlightModule;
import net.minecraft.client.Minecraft;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

/** Freunde/Granit-Spieler mit Umriss zeichnen (Spieler hervorheben). */
@Mixin(Minecraft.class)
public abstract class HighlightMixin {
    @Inject(method = "shouldEntityAppearGlowing(Lnet/minecraft/world/entity/Entity;)Z", at = @At("HEAD"), cancellable = true)
    private void novara$highlight(Entity e, CallbackInfoReturnable<Boolean> cir) {
        if (PlayerHighlightModule.colorFor(e) != 0) cir.setReturnValue(true);
    }
}
