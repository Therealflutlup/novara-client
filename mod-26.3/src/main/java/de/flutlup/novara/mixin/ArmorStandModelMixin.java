package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.StandManager;
import net.minecraft.client.model.geom.ModelPart;
import net.minecraft.client.model.object.armorstand.ArmorStandModel;
import net.minecraft.client.renderer.entity.state.ArmorStandRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Eingerichtete Rüstungsständer: Holzgestell ausblenden (der Spieler wird in StandLayer gezeichnet). */
@Mixin(ArmorStandModel.class)
public abstract class ArmorStandModelMixin {
    @Inject(method = "setupAnim(Lnet/minecraft/client/renderer/entity/state/ArmorStandRenderState;)V", at = @At("HEAD"))
    private void novara$reset(ArmorStandRenderState state, CallbackInfo ci) {
        for (ModelPart p : ((ArmorStandModel) (Object) this).allParts()) p.skipDraw = false;
    }

    @Inject(method = "setupAnim(Lnet/minecraft/client/renderer/entity/state/ArmorStandRenderState;)V", at = @At("TAIL"))
    private void novara$hide(ArmorStandRenderState state, CallbackInfo ci) {
        if (StandManager.get(((de.flutlup.novara.cosmetics.StandStateAccess) state).novara$standUuid()) == null) return;
        for (ModelPart p : ((ArmorStandModel) (Object) this).allParts()) p.skipDraw = true;
    }
}
