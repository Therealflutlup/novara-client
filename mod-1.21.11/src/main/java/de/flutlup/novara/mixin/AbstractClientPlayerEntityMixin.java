package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.CapeModule;
import net.minecraft.client.MinecraftClient;
import net.minecraft.client.network.AbstractClientPlayerEntity;
import net.minecraft.entity.player.SkinTextures;
import net.minecraft.util.AssetInfo;
import net.minecraft.util.Identifier;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(AbstractClientPlayerEntity.class)
public abstract class AbstractClientPlayerEntityMixin {

    @Inject(method = "getSkinTextures", at = @At("RETURN"), cancellable = true)
    private void novara$cape(CallbackInfoReturnable<SkinTextures> cir) {
        if (!ModuleManager.on(CapeModule.class)) return;
        AbstractClientPlayerEntity self = (AbstractClientPlayerEntity) (Object) this;
        CapeModule mod = ModuleManager.get(CapeModule.class);
        if (!mod.others.isOn() && self != MinecraftClient.getInstance().player) return;
        Identifier cape = CosmeticsManager.getCape(self.getUuid());
        if (cape == null) return;
        SkinTextures o = cir.getReturnValue();
        AssetInfo.TextureAsset c = new AssetInfo.TextureAssetInfo(cape, cape);
        cir.setReturnValue(new SkinTextures(o.body(), c, mod.elytra.isOn() ? c : o.elytra(), o.model(), o.secure()));
    }
}
