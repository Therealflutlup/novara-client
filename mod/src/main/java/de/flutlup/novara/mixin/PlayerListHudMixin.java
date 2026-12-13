package de.flutlup.novara.mixin;

import de.flutlup.novara.cosmetics.CosmeticsManager;
import de.flutlup.novara.module.ModuleManager;
import de.flutlup.novara.module.impl.BadgeModule;
import net.minecraft.client.gui.hud.PlayerListHud;
import net.minecraft.client.network.PlayerListEntry;
import net.minecraft.text.Text;
import net.minecraft.util.Formatting;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfoReturnable;

@Mixin(PlayerListHud.class)
public abstract class PlayerListHudMixin {

    @Inject(method = "getPlayerName", at = @At("RETURN"), cancellable = true)
    private void novara$badge(PlayerListEntry entry, CallbackInfoReturnable<Text> cir) {
        if (!ModuleManager.on(BadgeModule.class) || !ModuleManager.get(BadgeModule.class).tablist.isOn()) return;
        if (CosmeticsManager.isNovaraUser(entry.getProfile().getId())) {
            cir.setReturnValue(de.flutlup.novara.social.NameTags.decorate(entry.getProfile().getId(), cir.getReturnValue(), ModuleManager.get(BadgeModule.class).roles.isOn()));
        }
    }
}
