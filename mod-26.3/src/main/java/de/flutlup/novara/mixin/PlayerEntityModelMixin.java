package de.flutlup.novara.mixin;

import de.flutlup.novara.emote.EmoteManager;
import de.flutlup.novara.emote.Emotes;
import net.minecraft.client.Minecraft;
import net.minecraft.client.model.HumanoidModel;
import net.minecraft.client.model.player.PlayerModel;
import net.minecraft.client.renderer.entity.state.AvatarRenderState;
import net.minecraft.world.entity.Entity;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;

/** Spielt Emotes am Spielermodell ab. */
@Mixin(PlayerModel.class)
public abstract class PlayerEntityModelMixin {
    @Inject(method = "setupAnim(Lnet/minecraft/client/renderer/entity/state/AvatarRenderState;)V", at = @At("TAIL"))
    private void granit$emote(AvatarRenderState state, CallbackInfo ci) {
        var world = Minecraft.getInstance().level;
        if (world == null) return;
        Entity e = world.getEntity(state.id);
        if (e == null) return;
        Object[] a = EmoteManager.active(e.getUUID());
        if (a == null) return;
        Emotes.apply((HumanoidModel<?>) (Object) this, (String) a[0], (Float) a[1]);
    }
}
