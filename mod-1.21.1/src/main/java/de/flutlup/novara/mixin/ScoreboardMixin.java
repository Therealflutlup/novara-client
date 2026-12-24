package de.flutlup.novara.mixin;

import de.flutlup.novara.hud.impl.ScoreboardHud;
import net.minecraft.client.gui.DrawContext;
import net.minecraft.client.gui.hud.InGameHud;
import net.minecraft.client.render.RenderTickCounter;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Normales Scoreboard ausblenden, solange das Granit-Scoreboard an ist. */
@Mixin(InGameHud.class)
public abstract class ScoreboardMixin {
    @Inject(method = "renderScoreboardSidebar(Lnet/minecraft/client/gui/DrawContext;Lnet/minecraft/client/render/RenderTickCounter;)V", at = @At("HEAD"), cancellable = true)
    private void novara$hideSidebar(DrawContext ctx, RenderTickCounter delta, CallbackInfo ci) {
        if (ScoreboardHud.replacing) ci.cancel();
    }
}
