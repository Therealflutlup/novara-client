package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.CapeModule;
import net.minecraft.client.Minecraft;
import net.minecraft.client.player.AbstractClientPlayer;
import net.minecraft.core.ClientAsset;
import net.minecraft.resources.Identifier;
import net.minecraft.world.entity.player.PlayerSkin;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(AbstractClientPlayer.class)
public abstract class AbstractClientPlayerEntityMixin {

    @Inject(method = "getSkinTextures", at = @At("RETURN"), cancellable = true)
    private void novara$cape(CallbackInfoReturnable<PlayerSkin> cir) {
        if (!ModuleManager.on(CapeModule.class)) return;
        AbstractClientPlayer self = (AbstractClientPlayer) (Object) this;
        CapeModule mod = ModuleManager.get(CapeModule.class);
        if (!mod.others.isOn() && self != Minecraft.getInstance().player) return;
        Identifier cape = CosmeticsManager.getCape(self.getUUID());
        if (cape == null) return;
        PlayerSkin o = cir.getReturnValue();
        ClientAsset.Texture c = new ClientAsset.ResourceTexture(cape, cape);
        cir.setReturnValue(new PlayerSkin(o.body(), c, mod.elytra.isOn() ? c : o.elytra(), o.model(), o.secure()));
    }
}
