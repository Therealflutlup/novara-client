package de.flutlup.novara.module.impl;

import de.flutlup.novara.module.Category;
import de.flutlup.novara.module.Module;

public class HitboxModule extends Module {
    public HitboxModule() {
        super("Hitboxen", "Zeigt die Hitboxen von Spielern und Mobs", Category.PVP);
    }

    @Override public void onEnable() { if (mc.getEntityRenderDispatcher() != null) mc.getEntityRenderDispatcher().setRenderHitboxes(true); }
    @Override public void onDisable() { if (mc.getEntityRenderDispatcher() != null) mc.getEntityRenderDispatcher().setRenderHitboxes(false); }
    @Override public void onTick() {
        if (!mc.getEntityRenderDispatcher().shouldRenderHitboxes()) mc.getEntityRenderDispatcher().setRenderHitboxes(true);
    }
}
