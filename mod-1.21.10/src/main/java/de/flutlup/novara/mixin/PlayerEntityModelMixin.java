package de.flutlup.novara.mixin;

import de.flutlup.novara.emote.EmoteManager;
import de.flutlup.novara.emote.Emotes;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.render.entity.model.BipedEntityModel;
import net.minecraft.client.render.entity.model.PlayerEntityModel;
import net.minecraft.client.render.entity.state.PlayerEntityRenderState;
import net.minecraft.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Spielt Emotes am Spielermodell ab. */
@Mixin(PlayerEntityModel.class)
public abstract class PlayerEntityModelMixin {
    @Inject(method = "setAngles(Lnet/minecraft/client/render/entity/state/PlayerEntityRenderState;)V", at = @At("TAIL"))
    private void granit$emote(PlayerEntityRenderState state, CallbackInfo ci) {
        var world = MinecraftClient.getInstance().world;
        if (world == null) return;
        Entity e = world.getEntityById(state.id);
        if (e == null) return;
        Object[] a = EmoteManager.active(e.getUuid());
        if (a == null) return;
        Emotes.apply((BipedEntityModel<?>) (Object) this, (String) a[0], (Float) a[1]);
    }
}
