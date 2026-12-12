package de.flutlup.novara.util;

import net.minecraft.client.CloudStatus;
import net.minecraft.client.Minecraft;
import net.minecraft.client.Options;
import net.minecraft.server.level.ParticleStatus;

/** Stellt die Grafik auf maximale FPS ein. */
public final class FpsBoost {
    private FpsBoost() {}

    public static void apply() {
        Minecraft mc = Minecraft.getInstance();
        Options o = mc.options;
        o.cloudStatus().set(CloudStatus.OFF);
        o.entityShadows().set(false);
        o.particles().set(ParticleStatus.DECREASED);
        o.biomeBlendRadius().set(0);
        o.entityDistanceScaling().set(0.75);
        o.enableVsync().set(false);
        o.framerateLimit().set(260);
        if (o.renderDistance().get() > 12) o.renderDistance().set(12);
        if (o.simulationDistance().get() > 8) o.simulationDistance().set(8);
        o.save();
        if (mc.levelExtractor != null) mc.levelExtractor.allChanged();
    }
}
