package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;
import net.minecraft.network.chat.Component;

/** Ab 1.21.9 steuert Minecraft die Hitboxen selbst ueber F3 + B. */
public class HitboxModule extends Module {
    public HitboxModule() {
        super("Hitboxen", "Hitboxen anzeigen: in 1.21.11 mit F3 + B", Category.PVP);
    }

    @Override public void onEnable() {
        if (mc.player != null) mc.player.displayClientMessage(Component.literal("Hitboxen: drücke F3 + B"), true);
        setEnabled(false);
    }
}
