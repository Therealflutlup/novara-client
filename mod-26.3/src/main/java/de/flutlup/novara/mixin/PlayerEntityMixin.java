package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.BadgeModule;
import net.minecraft.ChatFormatting;
import net.minecraft.network.chat.Component;
import net.minecraft.world.entity.player.Player;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(Player.class)
public abstract class PlayerEntityMixin {

    @Inject(method = "getDisplayName", at = @At("RETURN"), cancellable = true)
    private void novara$badge(CallbackInfoReturnable<Component> cir) {
        Player self = (Player) (Object) this;
        if (!self.level().isClientSide()) return;
        if (!ModuleManager.on(BadgeModule.class) || !ModuleManager.get(BadgeModule.class).nametag.isOn()) return;
        if (CosmeticsManager.isNovaraUser(self.getUUID())) {
            cir.setReturnValue(de.flutlup.novara.social.NameTags.decorate(self.getUUID(), cir.getReturnValue(), ModuleManager.get(BadgeModule.class).roles.isOn()));
        }
    }
}
