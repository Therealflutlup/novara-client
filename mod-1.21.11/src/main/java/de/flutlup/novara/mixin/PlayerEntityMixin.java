package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.BadgeModule;
import net.minecraft.entity.player.PlayerEntity;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(PlayerEntity.class)
public abstract class PlayerEntityMixin {

    @Inject(method = "getDisplayName", at = @At("RETURN"), cancellable = true)
    private void novara$badge(CallbackInfoReturnable<Text> cir) {
        PlayerEntity self = (PlayerEntity) (Object) this;
        if (!self.getEntityWorld().isClient()) return;
        if (!ModuleManager.on(BadgeModule.class) || !ModuleManager.get(BadgeModule.class).nametag.isOn()) return;
        if (CosmeticsManager.isNovaraUser(self.getUuid())) {
            cir.setReturnValue(de.flutlup.novara.social.NameTags.decorate(self.getUuid(), cir.getReturnValue(), ModuleManager.get(BadgeModule.class).roles.isOn()));
        }
    }
}
