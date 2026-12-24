package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.StandManager;
import net.minecraft.client.model.ModelPart;
import net.minecraft.client.render.entity.model.ArmorStandEntityModel;
import net.minecraft.client.render.entity.state.ArmorStandEntityRenderState;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Eingerichtete Rüstungsständer: Holzgestell ausblenden (der Spieler wird in StandLayer gezeichnet). */
@Mixin(ArmorStandEntityModel.class)
public abstract class ArmorStandModelMixin {
    @Inject(method = "setAngles(Lnet/minecraft/client/render/entity/state/ArmorStandEntityRenderState;)V", at = @At("HEAD"))
    private void novara$reset(ArmorStandEntityRenderState state, CallbackInfo ci) {
        for (ModelPart p : ((ArmorStandEntityModel) (Object) this).getParts()) p.hidden = false;
    }

    @Inject(method = "setAngles(Lnet/minecraft/client/render/entity/state/ArmorStandEntityRenderState;)V", at = @At("TAIL"))
    private void novara$hide(ArmorStandEntityRenderState state, CallbackInfo ci) {
        if (StandManager.get(((de.flutlup.novara.cosmetics.StandStateAccess) state).novara$standUuid()) == null) return;
        for (ModelPart p : ((ArmorStandEntityModel) (Object) this).getParts()) p.hidden = true;
    }
}
