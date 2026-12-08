package de.flutlup.novara.util;

import net.minecraft.client.MinecraftClient;
import net.minecraft.client.option.CloudRenderMode;
import net.minecraft.client.option.GameOptions;
import net.minecraft.client.option.GraphicsMode;
import net.minecraft.client.option.ParticlesMode;

/** Stellt die Grafik auf maximale FPS ein. */
public final class FpsBoost {
    private FpsBoost() {}

    public static void apply() {
        MinecraftClient mc = MinecraftClient.getInstance();
        GameOptions o = mc.options;
        o.getGraphicsMode().setValue(GraphicsMode.FAST);
        o.getCloudRenderMode().setValue(CloudRenderMode.OFF);
        o.getEntityShadows().setValue(false);
        o.getParticles().setValue(ParticlesMode.DECREASED);
        o.getBiomeBlendRadius().setValue(0);
        o.getEntityDistanceScaling().setValue(0.75);
        o.getEnableVsync().setValue(false);
        o.getMaxFps().setValue(260);
        if (o.getViewDistance().getValue() > 12) o.getViewDistance().setValue(12);
        if (o.getSimulationDistance().getValue() > 8) o.getSimulationDistance().setValue(8);
        o.write();
        if (mc.worldRenderer != null) mc.worldRenderer.reload();
    }
}
