package de.flutlup.novara.mixin;

import de.flutlup.novara.hud.impl.ScoreboardHud;
import net.minecraft.client.DeltaTracker;
import net.minecraft.client.gui.GuiGraphicsExtractor;
import net.minecraft.client.gui.Hud;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Normales Scoreboard ausblenden, solange das Granit-Scoreboard an ist. */
@Mixin(Hud.class)
public abstract class ScoreboardMixin {
    @Inject(method = "extractScoreboardSidebar(Lnet/minecraft/client/gui/GuiGraphicsExtractor;Lnet/minecraft/client/DeltaTracker;)V", at = @At("HEAD"), cancellable = true)
    private void novara$hideSidebar(GuiGraphicsExtractor ctx, DeltaTracker delta, CallbackInfo ci) {
        if (ScoreboardHud.replacing) ci.cancel();
    }
}
