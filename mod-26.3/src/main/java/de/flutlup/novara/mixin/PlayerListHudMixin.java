package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.BadgeModule;
import net.minecraft.ChatFormatting;
import net.minecraft.client.gui.components.PlayerTabOverlay;
import net.minecraft.client.multiplayer.PlayerInfo;
import net.minecraft.network.chat.Component;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(PlayerTabOverlay.class)
public abstract class PlayerListHudMixin {

    @Inject(method = "getNameForDisplay", at = @At("RETURN"), cancellable = true)
    private void novara$badge(PlayerInfo entry, CallbackInfoReturnable<Component> cir) {
        if (!ModuleManager.on(BadgeModule.class) || !ModuleManager.get(BadgeModule.class).tablist.isOn()) return;
        if (CosmeticsManager.isNovaraUser(entry.getProfile().id())) {
            cir.setReturnValue(de.flutlup.novara.social.NameTags.decorate(entry.getProfile().id(), cir.getReturnValue(), ModuleManager.get(BadgeModule.class).roles.isOn()));
        }
    }
}
